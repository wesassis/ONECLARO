# TRACK-B-ANALYTICS-STATUS — DuckDB Analytics Engine Fixes

**Date:** 2026-09-02
**Owner:** Track B (CLARA / ONECLARO)
**Status:** DONE — 3 analytics bugs fixed, unit tests added, live smoke check passed
**Scope:** `src/oneclaro/analytics.py`, `tests/test_analytics_engine.py`, this status doc

## Summary

Fixed three concrete bugs in the DuckDB analytics layer (`AnalyticsEngine`) that made
the CES / FCR / Consistency KPIs meaningless or silently wrong:

| # | Bug | Fix |
|---|---|---|
| 1 | Dead `POSTGRES_READ_QUERY` constant referenced a non-existent `sr.active` column and filtered no data | Constant deleted; `_refresh_data` now builds `session_data` from `pg.session_registry WHERE status = 'active'` so only active sessions count toward live KPIs |
| 2 | `_compute_consistency` joined `customer_journey_shadow` on `cjs.session_id` (column does not exist) — query errored, exception handler swallowed it and returned a constant 100.0 | Join on `cjs.user_id = sr.user_id`; empty `{}` `context_metadata` (jsonb default) is treated as NULL (no shared memory) |
| 3 | `_compute_ces` counted `session_registry` rows (1 row per session → always 1.0) | CES now averages the number of **USER** messages per active session extracted from `context->'history'` (fewer messages = less effort) |

## Files Changed

| File | Change |
|---|---|
| `src/oneclaro/analytics.py` | Deleted `POSTGRES_READ_QUERY`; added `SESSION_DATA_VIEW_SQL` (active-only filter), `JOURNEY_DATA_VIEW_SQL`, and query constants `CES_QUERY`, `FCR_QUERY`, `CONSISTENCY_QUERY`; rewrote `_compute_ces` and `_compute_consistency` |
| `tests/test_analytics_engine.py` | New — 13 unit tests, no live Postgres required (in-memory DuckDB views + a fake-conn stub) |
| `TRACK-B-ANALYTICS-STATUS.md` | This document |

No other files were touched. No docker / DB schema changes.

## CES Approach Chosen

**DuckDB SQL with a lateral flatten over the JSONB history roles** (not a Python fallback):

```sql
SELECT COALESCE(AVG(user_msgs), 0.0), COUNT(*)
FROM (
    SELECT session_id,
           COALESCE(SUM(CASE WHEN m.role = 'user' THEN 1 ELSE 0 END), 0) AS user_msgs
    FROM session_data
    LEFT JOIN LATERAL (
        SELECT unnest(json_extract_string(context -> 'history', '$[*].role')) AS role
    ) AS m ON TRUE
    WHERE session_id IS NOT NULL
    GROUP BY session_id
) AS per_session
```

Why: `json_extract_string(context -> 'history', '$[*].role')` was verified against the live
DB and returns the array of roles; `unnest` + `LEFT JOIN LATERAL` counts `role = 'user'`
entries while keeping sessions with missing / empty / NULL history as 0-effort rows
(verified: `[]`, missing `history` key, and NULL context all yield 0 and remain in the sample).
A JSONPath filter (`$[*]?(@.role == "user")`) was tested first and is **not supported** by the
installed DuckDB 1.5.4 (`Binder Error: JSON path error`), so the lateral approach was used.

## Verification

- **pytest:** `python -m pytest tests/ -q` → `82 passed, 1 failed`
  - The single failure is the pre-existing `tests/test_identity_prism_contract.py::TestIdentityPrismContract::test_prism_mock_register_user` (unrelated, present at baseline, left untouched).
  - New file: `13 passed` (`tests/test_analytics_engine.py` — query-string assertions, `compute_kpis()` with no connection, CES averaging on canned rows and on real in-memory DuckDB, consistency join semantics incl. empty-`{}` shadow handling, FCR).
  - Note: the collected test count grew vs. the 54-test baseline because other track files
    (e.g. `test_copilot.py`, `test_redis_cache.py`, `test_prism_contract.py`) are present in the
    working tree; all baseline-passing tests still pass.

- **Live smoke check** (localhost:5432, user `oneclaro` / `oneclaro_dev`, db `oneclaro`,
  `AnalyticsEngine.initialize()` + `compute_kpis()`):

  | KPI | Value | sample_size |
  |---|---|---|
  | CES | **1.8947** | 19 active sessions |
  | FCR | **47.3684 %** | 19 active sessions |
  | Consistency | **0.0 %** | 19 active sessions |

- **Seed-state expectation:** restricting CES to the 4 seeded demo sessions
  (`session-default`, `session-support`, `session-billing`, `session-handoff`, which carry
  1, 1, 1, and 3 user messages) yields exactly **CES = 1.5** — matching the task target.

- **Consistency on live data is legitimately 0.0:** the 6 active sessions owned by the demo
  user `793f3803-0aab-45c8-b0ac-586d088866f4` have **no** `customer_journey_shadow` row
  (`reset-demo` does not seed the shadow table), and the 13 remaining active sessions have
  `user_id = NULL`. With the corrected `cjs.user_id = sr.user_id` join, no active session has
  shared-memory context, so 0% consistency is the correct live result (previously the broken
  join silently returned 100.0). Unit tests prove the join yields meaningful, non-constant
  values (e.g. 25.0%, 0.0% cases) when shadow data exists.
