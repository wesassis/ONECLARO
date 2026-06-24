import logging
from datetime import datetime, timezone
from typing import Optional
import duckdb

from src.oneclaro.schemas import KPIMetric, KPIMetricsResponse

logger = logging.getLogger(__name__)

POSTGRES_READ_QUERY = """
SELECT
    sr.session_id,
    sr.last_intent,
    sr.handoff_pending,
    sr.context,
    cjs.context AS journey_context,
    cjs.updated_at
FROM session_registry sr
LEFT JOIN customer_journey_shadow cjs ON cjs.session_id = sr.session_id
WHERE sr.active = true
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
            self._conn.execute("CREATE OR REPLACE VIEW session_data AS SELECT * FROM pg.session_registry")
            self._conn.execute("CREATE OR REPLACE VIEW journey_data AS SELECT * FROM pg.customer_journey_shadow")
            self._last_refresh = datetime.now(timezone.utc)
            logger.debug("DuckDB data refreshed from PostgreSQL")
        except Exception as exc:
            logger.warning("Failed to refresh DuckDB data from PostgreSQL: %s", exc)
            self._conn.execute("DROP VIEW IF EXISTS session_data")
            self._conn.execute("DROP VIEW IF EXISTS journey_data")
            self._conn.execute(
                "CREATE OR REPLACE VIEW session_data AS SELECT * FROM (VALUES (NULL::VARCHAR)) AS t(session_id) WHERE 1=0"
            )
            self._conn.execute(
                "CREATE OR REPLACE VIEW journey_data AS SELECT * FROM (VALUES (NULL::VARCHAR)) AS t(session_id) WHERE 1=0"
            )

    def compute_kpis(self) -> KPIMetricsResponse:
        if self._conn is None:
            now = datetime.now(timezone.utc)
            return KPIMetricsResponse(
                ces=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                fcr=KPIMetric(value=0.0, timestamp=now, sample_size=0),
                consistency_score=KPIMetric(value=0.0, timestamp=now, sample_size=0),
            )

        try:
            ces = self._compute_ces()
            fcr = self._compute_fcr()
            consistency = self._compute_consistency()
        except Exception as exc:
            logger.warning("KPI computation failed, refreshing data: %s", exc)
            self._refresh_data()
            ces = self._compute_ces()
            fcr = self._compute_fcr()
            consistency = self._compute_consistency()

        return KPIMetricsResponse(ces=ces, fcr=fcr, consistency_score=consistency)

    def _compute_ces(self) -> KPIMetric:
        try:
            row = self._conn.execute("""
                SELECT
                    COALESCE(AVG(msg_count), 0.0) AS avg_effort,
                    COUNT(*) AS sample_size
                FROM (
                    SELECT session_id, COUNT(*) AS msg_count
                    FROM session_data
                    WHERE session_id IS NOT NULL
                    GROUP BY session_id
                ) sub
            """).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_fcr(self) -> KPIMetric:
        try:
            row = self._conn.execute("""
                SELECT
                    CASE
                        WHEN COUNT(*) = 0 THEN 0.0
                        ELSE CAST(SUM(CASE WHEN handoff_pending = false THEN 1 ELSE 0 END) AS FLOAT)
                             / CAST(COUNT(*) AS FLOAT) * 100.0
                    END AS fcr_pct,
                    COUNT(*) AS sample_size
                FROM session_data
                WHERE session_id IS NOT NULL
            """).fetchone()
            value = float(row[0]) if row else 0.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 0.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def _compute_consistency(self) -> KPIMetric:
        try:
            row = self._conn.execute("""
                SELECT
                    CASE
                        WHEN COUNT(*) = 0 THEN 100.0
                        ELSE CAST(SUM(CASE
                            WHEN sr.context IS NOT NULL
                             AND cjs.context IS NOT NULL
                             THEN 1 ELSE 0
                        END) AS FLOAT) / CAST(COUNT(*) AS FLOAT) * 100.0
                    END AS consistency_pct,
                    COUNT(*) AS sample_size
                FROM session_data sr
                LEFT JOIN journey_data cjs ON cjs.session_id = sr.session_id
                WHERE sr.session_id IS NOT NULL
            """).fetchone()
            value = float(row[0]) if row else 100.0
            sample = int(row[1]) if row else 0
        except Exception:
            value = 100.0
            sample = 0
        return KPIMetric(value=value, timestamp=datetime.now(timezone.utc), sample_size=sample)

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None
            logger.info("DuckDB connection closed")