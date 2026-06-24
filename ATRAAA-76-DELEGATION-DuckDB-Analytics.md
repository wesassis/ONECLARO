# Delegation: ATRAAA-76b — DuckDB Real-Time Analytics Engine

**From:** CEO/CTO (9da4903e)
**To:** Carlos Augusto — Senior Backend & Data Engineer (Backend Agent)
**Parent Task:** ATRAAA-76 — PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Integrate a local DuckDB in-process engine alongside PostgreSQL 16 inside the FastAPI process to compute real-time KPI metrics from session and journey data.

## Current Baseline

- PostgreSQL 16 running via docker-compose (`timescale/timescaledb:latest-pg16`)
- Tables: `customer_journey_shadow`, `session_registry`, `cross_channel_ledger`, `customer_profiles`
- FastAPI lifespan startup exists in `src/main.py`
- `duckdb` is **NOT** in `requirements.txt` — must be added
- `pandas` (v3.0.2) and `pyarrow` (v24.0.0) are already installed — useful for DuckDB exchange

## Scope

1. **DuckDB Dependency** — Add `duckdb` to `requirements.txt`

2. **DuckDB Integration** — Create `src/oneclaro/analytics.py` with `AnalyticsEngine` class:
   - Initialize an in-memory DuckDB connection at FastAPI startup (lifespan event)
   - Connect to PostgreSQL via DuckDB's `postgres_scanner` extension OR copy data periodically
   - Design for read-only analytics; PostgreSQL remains the transactional source of truth

3. **KPI Metric Queries** — Implement optimized DuckDB queries for:
   - **CES (Customer Effort Score)**: Total interactions per session before intent resolution. Count messages and state transitions per `session_id`.
   - **FCR (First Contact Resolution)**: Percentage of sessions resolved without handoff. Compare `session_registry` where `handoff_pending = false` against total.
   - **Consistency Score**: Parity index comparing React UI state (from `session_registry.context`) with DB-persisted context (from `customer_journey_shadow`). Flag mismatches.

4. **Analytics API Endpoint** — Add `GET /api/analytics/kpis` to FastAPI:
   - Returns JSON with `ces`, `fcr`, `consistency_score` fields
   - Each metric includes `value`, `timestamp`, and `sample_size`
   - Response latency < 500ms

5. **Pydantic Schemas** — Add to `src/oneclaro/schemas.py`:
   - `KPIMetric(BaseModel)` with `value: float`, `timestamp: datetime`, `sample_size: int`
   - `KPIMetricsResponse(BaseModel)` with `ces: KPIMetric`, `fcr: KPIMetric`, `consistency_score: KPIMetric`

6. **FastAPI Startup/Lifespan** — Update `src/main.py` to initialize `AnalyticsEngine` on startup and inject it into routes

## Files to Modify/Create

- `requirements.txt` — ADD: `duckdb`
- `src/oneclaro/analytics.py` — NEW: `AnalyticsEngine` class with DuckDB queries
- `src/oneclaro/schemas.py` — ADD: KPI response schemas (`KPIMetric`, `KPIMetricsResponse`)
- `src/main.py` — MODIFY: Add lifespan startup for DuckDB, add `GET /api/analytics/kpis` route
- `src/oneclaro/config.py` — MODIFY: Add DuckDB settings if needed

## Acceptance Criteria

- [ ] `duckdb` added to `requirements.txt` and installable
- [ ] DuckDB in-memory connection initializes at FastAPI startup
- [ ] `GET /api/analytics/kpis` returns CES, FCR, and Consistency Score as validated JSON
- [ ] Metrics are computed from actual PostgreSQL session/journey data (via postgres_scanner or periodic copy)
- [ ] Endpoint latency < 500ms for typical payload sizes
- [ ] DuckDB gracefully handles empty data (returns zeros/null instead of errors)
- [ ] All existing tests still pass (`pytest tests/ -v`)
- [ ] Response includes `timestamp` and `sample_size` per metric

## Dependencies

- Works alongside PostgreSQL 16 — DuckDB is read-only/analytics, PostgreSQL is transactional
- No changes needed to PostgreSQL schema (leverages existing `session_registry`, `customer_journey_shadow`, `cross_channel_ledger`)
- `pandas` and `pyarrow` already available for data exchange