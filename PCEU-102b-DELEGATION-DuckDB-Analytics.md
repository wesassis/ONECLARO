# DELEGATION: PCEU-102b - DuckDB Real-Time Analytics Engine

**Assigned to:** Backend Agent (98b86327-54dd-4b4a-9447-45dd445a7324)
**Parent Task:** [ATRAAA-75](/ATRAAA/issues/ATRAAA-75) - PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Integrate a local DuckDB engine alongside PostgreSQL 16 inside the FastAPI process to compute real-time KPI metrics from session and journey data.

## Scope

1. **DuckDB Integration** - Add DuckDB in-process connection to FastAPI:
   - Install `duckdb` Python package
   - Create `src/oneclaro/analytics.py` with `AnalyticsEngine` class
   - Initialize DuckDB at FastAPI startup (lifespan event)
   - Connect to PostgreSQL shadow tables via DuckDB `postgres_scanner` or copy data periodically

2. **KPI Metric Queries** - Implement optimized DuckDB queries for:
   - **CES (Customer Effort Score)**: Total interactions per session before intent resolution. Count messages and state transitions per `session_id`.
   - **FCR (First Contact Resolution)**: Percentage of sessions resolved without handoff. Compare `session_registry` where `handoff_pending = false` against total.
   - **Consistency Score**: Parity index comparing React UI state (from `session_registry.context`) with DB-persisted context (from `customer_journey_shadow`). Flag mismatches.

3. **Analytics API Endpoint** - Add `GET /api/analytics/kpis` to FastAPI:
   - Returns JSON with `ces`, `fcr`, `consistency_score` fields
   - Each metric includes `value`, `timestamp`, and `sample_size`
   - Response latency < 500ms

4. **Pydantic Schemas** - Add to `src/oneclaro/schemas.py`:
   - `KPIMetrics(BaseModel)` with ces, fcr, consistency_score fields
   - `AnalyticsResponse(BaseModel)` wrapping metrics with metadata

## Files to Create/Modify

- `src/oneclaro/schemas.py` - Add KPI response schemas
- `src/oneclaro/analytics.py` - New file with AnalyticsEngine and DuckDB queries
- `src/main.py` - Add `/api/analytics/kpis` route and DuckDB startup
- `src/oneclaro/config.py` - Add DuckDB settings if needed

## Acceptance Criteria

- [ ] DuckDB integrates with FastAPI startup lifecycle
- [ ] `GET /api/analytics/kpis` returns CES, FCR, and Consistency Score as JSON
- [ ] Metrics are computed from actual PostgreSQL session/journey data
- [ ] Endpoint latency < 500ms for typical payload sizes
- [ ] DuckDB gracefully handles empty data (returns zeros/null instead of errors)

## Dependencies

- Works alongside PostgreSQL 16 - DuckDB is read-only/analytics, PostgreSQL is transactional
- No changes needed to PostgreSQL schema