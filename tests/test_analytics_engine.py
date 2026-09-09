import inspect
import json
from datetime import datetime

import duckdb
import pytest

from src.oneclaro.analytics import (
    AnalyticsEngine,
    CES_QUERY,
    CONSISTENCY_QUERY,
    SESSION_DATA_VIEW_SQL,
    LEDGER_DATA_VIEW_SQL,
    NPS_QUERY,
    COST_PER_CONTACT_QUERY,
    TTM_QUERY,
)
from src.oneclaro.schemas import KPIMetricsResponse


def _analytics_source() -> str:
    source_file = inspect.getsourcefile(AnalyticsEngine)
    assert source_file is not None
    with open(source_file, encoding="utf-8") as fh:
        return fh.read()


def _make_conn(sessions, journeys, ledgers=None):
    """Build an in-memory DuckDB connection with session_data / journey_data /
    ledger_data views shaped like the live PostgreSQL tables (no Postgres)."""
    conn = duckdb.connect(":memory:")
    conn.execute(
        "CREATE TABLE session_data_tmp ("
        "session_id VARCHAR, user_id VARCHAR, context JSON, "
        "handoff_pending BOOLEAN, status VARCHAR)"
    )
    for sid, uid, context, handoff_pending, status in sessions:
        conn.execute(
            "INSERT INTO session_data_tmp VALUES (?, ?, ?::JSON, ?, ?)",
            [sid, uid, json.dumps(context) if context is not None else None,
             handoff_pending, status],
        )
    conn.execute("CREATE VIEW session_data AS SELECT * FROM session_data_tmp")

    conn.execute(
        "CREATE TABLE journey_data_tmp (user_id VARCHAR, context_metadata JSON)"
    )
    for uid, metadata in journeys:
        conn.execute(
            "INSERT INTO journey_data_tmp VALUES (?, ?::JSON)",
            [uid, json.dumps(metadata) if metadata is not None else None],
        )
    conn.execute("CREATE VIEW journey_data AS SELECT * FROM journey_data_tmp")

    conn.execute(
        "CREATE TABLE ledger_data_tmp (session_id VARCHAR, event_type VARCHAR)"
    )
    for s, e in (ledgers or []):
        conn.execute("INSERT INTO ledger_data_tmp VALUES (?, ?)", [s, e])
    conn.execute("CREATE VIEW ledger_data AS SELECT * FROM ledger_data_tmp")
    return conn


def _engine_with(conn) -> AnalyticsEngine:
    engine = AnalyticsEngine(database_url="postgresql+asyncpg://user:pass@localhost/db")
    engine._conn = conn
    return engine


class TestQueryStrings:
    def test_consistency_query_joins_on_user_id(self):
        assert "cjs.user_id = sr.user_id" in CONSISTENCY_QUERY
        assert "cjs.session_id" not in CONSISTENCY_QUERY

    def test_session_data_view_filters_active_status(self):
        assert SESSION_DATA_VIEW_SQL is not None
        assert "status = 'active'" in SESSION_DATA_VIEW_SQL
        source = _analytics_source()
        assert "status = 'active'" in source

    def test_dead_postgres_read_query_removed(self):
        source = _analytics_source()
        assert "POSTGRES_READ_QUERY" not in source
        assert "sr.active" not in source

    def test_consistency_query_handles_empty_shadow_metadata(self):
        assert "context_metadata" in CONSISTENCY_QUERY
        assert "cjs.context_metadata <> '{}'" in CONSISTENCY_QUERY

    def test_ledger_view_and_ttm_query_defined(self):
        assert "cross_channel_ledger" in LEDGER_DATA_VIEW_SQL
        assert "l.session_id = sr.session_id" in TTM_QUERY

    def test_nps_and_cost_queries_defined(self):
        assert "repetition" in NPS_QUERY
        assert "handoff_pending" in COST_PER_CONTACT_QUERY


class TestComputeKpisNoConnection:
    def test_compute_kpis_returns_zeros_when_conn_none(self):
        engine = AnalyticsEngine(database_url="postgresql+asyncpg://user:pass@localhost/db")
        assert engine._conn is None
        response = engine.compute_kpis()
        assert isinstance(response, KPIMetricsResponse)
        for metric in (response.ces, response.fcr, response.consistency_score,
                       response.nps, response.cost_per_contact, response.ttm):
            assert metric.value == 0.0
            assert metric.sample_size == 0
            assert isinstance(metric.timestamp, datetime)


class TestComputeCes:
    def test_ces_averages_user_messages_per_session(self):
        seed_histories = {
            "session-default": [
                {"role": "user"}, {"role": "assistant"},
            ],
            "session-support": [
                {"role": "user"}, {"role": "assistant"},
            ],
            "session-billing": [
                {"role": "user"}, {"role": "assistant"},
            ],
            "session-handoff": [
                {"role": "user"}, {"role": "assistant"},
                {"role": "user"}, {"role": "assistant"},
                {"role": "user"},
            ],
        }
        sessions = [
            (sid, "793f3803-0aab-45c8-b0ac-586d088866f4",
             {"plan": "Claro Fibra 500MB", "history": history}, False, "active")
            for sid, history in seed_histories.items()
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_ces()
        assert metric.sample_size == 4
        assert metric.value == pytest.approx(1.5)

    def test_ces_counts_only_user_messages(self):
        sessions = [
            ("s-with-assistant", "u1",
             {"history": [{"role": "assistant"}, {"role": "assistant"}]}, False, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_ces()
        assert metric.sample_size == 1
        assert metric.value == pytest.approx(0.0)

    def test_ces_sessions_without_history_count_as_zero(self):
        sessions = [
            ("s-empty-history", "u1", {"plan": "x", "history": []}, False, "active"),
            ("s-no-history-key", "u2", {"plan": "x"}, False, "active"),
            ("s-null-context", "u3", None, False, "active"),
            ("s-one-user", "u4", {"history": [{"role": "user"}]}, False, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_ces()
        assert metric.sample_size == 4
        assert metric.value == pytest.approx(0.25)

    def test_ces_uses_canned_rows_from_fake_conn(self):
        class FakeResult:
            def __init__(self, row):
                self._row = row

            def fetchone(self):
                return self._row

        class FakeConn:
            def __init__(self, row):
                self._row = row

            def execute(self, _sql):
                return FakeResult(self._row)

        engine = _engine_with(FakeConn((1.5, 4)))
        metric = engine._compute_ces()
        assert metric.value == 1.5
        assert metric.sample_size == 4


class TestComputeConsistency:
    def test_consistency_counts_shared_memory_sessions(self):
        sessions = [
            ("sess-a", "u1", {"plan": "x"}, False, "active"),
            ("sess-b", "u2", {"plan": "y"}, False, "active"),
            ("sess-c", "u3", {"plan": "z"}, True, "active"),
            ("sess-d", None, {"plan": "w"}, False, "active"),
        ]
        journeys = [
            ("u1", {"plan": "x"}),
            ("u2", {}),
            ("u99", {"plan": "other"}),
        ]
        engine = _engine_with(_make_conn(sessions, journeys))
        metric = engine._compute_consistency()
        assert metric.sample_size == 4
        assert metric.value == pytest.approx(25.0)

    def test_consistency_empty_shadow_metadata_is_not_memory(self):
        sessions = [("sess-a", "u1", {"plan": "x"}, False, "active")]
        journeys = [("u1", {})]
        engine = _engine_with(_make_conn(sessions, journeys))
        metric = engine._compute_consistency()
        assert metric.sample_size == 1
        assert metric.value == pytest.approx(0.0)

    def test_consistency_no_matching_shadow_is_not_memory(self):
        sessions = [("sess-a", "u1", {"plan": "x"}, False, "active")]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_consistency()
        assert metric.sample_size == 1
        assert metric.value == pytest.approx(0.0)


class TestComputeFcr:
    def test_fcr_counts_sessions_without_handoff(self):
        sessions = [
            ("sess-a", "u1", {"plan": "x"}, False, "active"),
            ("sess-b", "u2", {"plan": "y"}, True, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_fcr()
        assert metric.sample_size == 2
        assert metric.value == pytest.approx(50.0)


class TestComputeNps:
    def test_nps_promoters_minus_detractors(self):
        sessions = [
            # promoter: no repetition, no handoff
            ("s1", "u1", {"plan": "x"}, False, "active"),
            # detractor: handoff
            ("s2", "u2", {"plan": "y"}, True, "active"),
            # detractor: repeated info
            ("s3", "u3", {"plan": "z", "repetition_count": 2}, False, "active"),
            # passive: repetition 0, no handoff -> promoter count 2
            ("s4", "u4", {"plan": "w"}, False, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_nps()
        assert metric.sample_size == 4
        assert metric.value == pytest.approx(0.0)  # (2 - 2) / 4 * 100

    def test_nps_promoter_majority_positive(self):
        sessions = [
            ("s1", "u1", {"plan": "x"}, False, "active"),
            ("s2", "u2", {"plan": "y"}, True, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_nps()
        assert metric.sample_size == 2
        assert metric.value == pytest.approx(0.0)

        sessions = [
            ("s1", "u1", {"plan": "x"}, False, "active"),
            ("s2", "u2", {"plan": "y"}, False, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_nps()
        assert metric.value == pytest.approx(100.0)


class TestComputeCostPerContact:
    def test_avg_cost_mixes_digital_and_handoff(self):
        sessions = [
            ("s1", "u1", {"plan": "x"}, False, "active"),
            ("s2", "u2", {"plan": "y"}, True, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, []))
        metric = engine._compute_cost_per_contact()
        assert metric.sample_size == 2
        assert metric.value == pytest.approx((8.0 + 23.0) / 2)


class TestComputeTtm:
    def test_reuse_index_counts_sessions_in_ledger(self):
        sessions = [
            ("s1", "u1", {"plan": "x"}, False, "active"),
            ("s2", "u2", {"plan": "y"}, False, "active"),
        ]
        ledgers = [("s1", "channel_shift")]
        engine = _engine_with(_make_conn(sessions, [], ledgers))
        metric = engine._compute_ttm()
        assert metric.sample_size == 2
        assert metric.value == pytest.approx(50.0)

    def test_reuse_index_zero_without_ledger(self):
        sessions = [
            ("s1", "u1", {"plan": "x"}, False, "active"),
            ("s2", "u2", {"plan": "y"}, False, "active"),
        ]
        engine = _engine_with(_make_conn(sessions, [], []))
        metric = engine._compute_ttm()
        assert metric.sample_size == 2
        assert metric.value == pytest.approx(0.0)