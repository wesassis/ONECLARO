import logging
from datetime import datetime, timezone
from typing import Optional
import duckdb

from src.oneclaro.schemas import KPIMetric, KPIMetricsResponse

logger = logging.getLogger(__name__)

# Live KPIs only consider sessions still in 'active' status; the session_data
# view is built from this filter so every downstream KPI query is consistent.
SESSION_DATA_VIEW_SQL = """
CREATE OR REPLACE VIEW session_data AS
SELECT * FROM pg.session_registry
WHERE status = 'active'
"""

JOURNEY_DATA_VIEW_SQL = """
CREATE OR REPLACE VIEW journey_data AS
SELECT * FROM pg.customer_journey_shadow
"""

LEDGER_DATA_VIEW_SQL = """
CREATE OR REPLACE VIEW ledger_data AS
SELECT * FROM pg.cross_channel_ledger
"""

# CES = average number of USER messages per active session (customer effort:
# fewer messages = less effort). The role list is extracted from the JSONB
# context->'history' array; sessions with no history contribute 0 messages.
CES_QUERY = """
SELECT
    COALESCE(AVG(user_msgs), 0.0) AS avg_effort,
    COUNT(*) AS sample_size
FROM (
    SELECT
        session_id,
        COALESCE(SUM(CASE WHEN m.role = 'user' THEN 1 ELSE 0 END), 0) AS user_msgs
    FROM session_data
    LEFT JOIN LATERAL (
        SELECT unnest(json_extract_string(context -> 'history', '$[*].role')) AS role
    ) AS m ON TRUE
    WHERE session_id IS NOT NULL
    GROUP BY session_id
) AS per_session
"""

FCR_QUERY = """
SELECT
    CASE
        WHEN COUNT(*) = 0 THEN 0.0
        ELSE CAST(SUM(CASE WHEN handoff_pending = false THEN 1 ELSE 0 END) AS FLOAT)
             / CAST(COUNT(*) AS FLOAT) * 100.0
    END AS fcr_pct,
    COUNT(*) AS sample_size
FROM session_data
WHERE session_id IS NOT NULL
"""

# Consistency = % of active sessions where both the session context and the
# journey shadow context (shared memory across channels) are non-empty.
# customer_journey_shadow is keyed by user_id (no session_id column), and an
# empty '{}' context_metadata (jsonb default) is treated as no shared memory.
CONSISTENCY_QUERY = """
SELECT
    CASE
        WHEN COUNT(*) = 0 THEN 100.0
        ELSE CAST(SUM(CASE
            WHEN sr.context IS NOT NULL
             AND cjs.context_metadata IS NOT NULL
             AND cjs.context_metadata <> '{}'
             THEN 1 ELSE 0
        END) AS FLOAT) / CAST(COUNT(*) AS FLOAT) * 100.0
    END AS consistency_pct,
    COUNT(*) AS sample_size
FROM session_data sr
LEFT JOIN journey_data cjs ON cjs.user_id = sr.user_id
WHERE sr.session_id IS NOT NULL
"""

# NPS = promoters minus detractors, as a share of active sessions.
# Promoter: no repetition (repetition_count = 0) and no handoff (resolved in
# the first contact). Detractor: repeated info or escalated to a human.
NPS_QUERY = """
SELECT
    CASE
        WHEN COUNT(*) = 0 THEN 0.0
        ELSE (CAST(SUM(CASE WHEN repetition = 0 AND handoff_pending = false THEN 1 ELSE 0 END) AS FLOAT)
              - CAST(SUM(CASE WHEN repetition > 0 OR handoff_pending = true THEN 1 ELSE 0 END) AS FLOAT))
             / CAST(COUNT(*) AS FLOAT) * 100.0
    END AS nps,
    COUNT(*) AS sample_size
FROM (
    SELECT
        session_id,
        COALESCE(CAST(json_extract(context, '$.repetition_count') AS INTEGER), 0) AS repetition,
        handoff_pending
    FROM session_data
    WHERE session_id IS NOT NULL
) AS sub
"""

# Cost per contact: digital-only contact costs R$ 8,00; a handoff to the call
# center (transbordo) adds a voice surcharge of R$ 15,00. Avg across sessions.
COST_PER_CONTACT_QUERY = """
SELECT
    COALESCE(AVG(CASE WHEN handoff_pending = true THEN 23.0 ELSE 8.0 END), 0.0) AS avg_cost,
    COUNT(*) AS sample_size
FROM session_data
WHERE session_id IS NOT NULL
"""

# TTM (tempo de entrega): % of active sessions whose journey reused the shared
# memory across channels (present in the cross-channel ledger). The higher the
# reuse, the less each squad rebuilds — the pitch's "conecta uma vez, reutiliza
# para sempre".
TTM_QUERY = """
SELECT
    CASE
        WHEN COUNT(*) = 0 THEN 0.0
        ELSE CAST(COUNT(DISTINCT CASE WHEN l.session_id IS NOT NULL THEN sr.session_id END) AS FLOAT)
             / CAST(COUNT(*) AS FLOAT) * 100.0
    END AS reuse_pct,
    COUNT(*) AS sample_size
FROM session_data sr
LEFT JOIN ledger_data l ON l.session_id = sr.session_id
WHERE sr.session_id IS NOT NULL
"""


class AnalyticsEngine:
    def __init__(self, database_url: str, refresh_interval_s: int = 60):
        self._database_url = database_url
        self._refresh_interval_s = refresh_interval_s
        self._conn: Optional[duckdb.DuckDBPyConnection] = None
        self._last_refresh: Optional[datetime] = None

    def initialize(self) -> None:
        self._conn = duckdb.connect(":memory:")
        self._conn.execute("INSTALL postgres_scanner")
        self._conn.execute("LOAD postgres_scanner")
        pg_url = self._database_url.replace("postgresql+asyncpg://", "postgresql://")
        self._postgres_url = pg_url
        self._refresh_data()
        logger.info("DuckDB AnalyticsEngine initialized (in-memory)")

    def _refresh_data(self) -> None:
        if self._conn is None:
            return
        try:
            attach_ddl = f"ATTACH '{self._postgres_url}' AS pg (TYPE postgres, READ_ONLY)"
            self._conn.execute(attach_ddl)
            self._conn.execute(SESSION_DATA_VIEW_SQL)
            self._conn.execute(JOURNEY_DATA_VIEW_SQL)
            self._conn.execute(LEDGER_DATA_VIEW_SQL)
            self._last_refresh = datetime.now(timezone.utc)
            logger.debug("DuckDB data refreshed from PostgreSQL")
        except Exception as exc:
            logger.warning("Failed to refresh DuckDB data from PostgreSQL: %s", exc)
            self._conn.execute("DROP VIEW IF EXISTS session_data")
            self._conn.execute("DROP VIEW IF EXISTS journey_data")
            self._conn.execute("DROP VIEW IF EXISTS ledger_data")
            self._conn.execute(
                "CREATE OR REPLACE VIEW session_data AS SELECT * FROM (VALUES (NULL::VARCHAR)) AS t(session_id) WHERE 1=0"
            )
            self._conn.execute(
                "CREATE OR REPLACE VIEW journey_data AS SELECT * FROM (VALUES (NULL::VARCHAR)) AS t(session_id) WHERE 1=0"
            )
            self._conn.execute(
                "CREATE OR REPLACE VIEW ledger_data AS SELECT * FROM (VALUES (NULL::VARCHAR)) AS t(session_id) WHERE 1=0"
            )

    def compute_kpis(self) -> KPIMetricsResponse:
        if self._conn is None:
            now = datetime.now(timezone.utc)
            return KPIMetricsResponse(
                ces=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                fcr=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                consistency_score=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                nps=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                cost_per_contact=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                ttm=KPIMetric(value=0.0, timestamp=now, sample_size=0),
            )

        try:
            ces = self._compute_ces()
            fcr = self._compute_fcr()
            consistency = self._compute_consistency()
            nps = self._compute_nps()
            cost = self._compute_cost_per_contact()
            ttm = self._compute_ttm()
        except Exception as exc:
            logger.warning("KPI computation failed, refreshing data: %s", exc)
            self._refresh_data()
            ces = self._compute_ces()
            fcr = self._compute_fcr()
            consistency = self._compute_consistency()
            nps = self._compute_nps()
            cost = self._compute_cost_per_contact()
            ttm = self._compute_ttm()

        return KPIMetricsResponse(
            ces=ces,
            fcr=fcr,
            consistency_score=consistency,
            nps=nps,
            cost_per_contact=cost,
            ttm=ttm,
        )

    def _compute_ces(self) -> KPIMetric:
        try:
            row = self._conn.execute(CES_QUERY).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_fcr(self) -> KPIMetric:
        try:
            row = self._conn.execute(FCR_QUERY).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_consistency(self) -> KPIMetric:
        try:
            row = self._conn.execute(CONSISTENCY_QUERY).fetchone()
            value = float(row[0]) if row else 100.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 100.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_nps(self) -> KPIMetric:
        try:
            row = self._conn.execute(NPS_QUERY).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_cost_per_contact(self) -> KPIMetric:
        try:
            row = self._conn.execute(COST_PER_CONTACT_QUERY).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_ttm(self) -> KPIMetric:
        try:
            row = self._conn.execute(TTM_QUERY).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None
            logger.info("DuckDB connection closed")