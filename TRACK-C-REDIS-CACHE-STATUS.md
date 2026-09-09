# TRACK-C Status — Redis Hot-Session Cache Layer

**Date:** 2026-09-02
**Track:** C — Redis Stack: hot session, temporary context (SPEC.md stack table)
**Status:** DONE — Implemented, verified, tests passing

## Summary

Added a Redis cache-aside layer on top of `SessionStore`. Redis Stack
(`redis/redis-stack` in docker-compose, port 6379) was previously unused by
the application code; session memory lived exclusively in
`session_registry` via SQLAlchemy async. Now every session read/write goes
through a hot cache key (`session:hot:{session_id}`, TTL 30 minutes) that
gracefully degrades to DB-only when Redis is down — a Redis outage can
never break chat.

## What Was Added

| File | Change |
|---|---|
| `src/oneclaro/config.py` | Added `REDIS_URL` (default `redis://localhost:6379/0`) and `REDIS_CACHE_TTL_SECONDS` (default `1800` — 30 min hot window) |
| `src/oneclaro/cache.py` (new) | `RedisCache` wrapper around `redis.asyncio.Redis`: lazy-connect on first use, keys `session:hot:{session_id}`, payload `{"context", "last_intent", "last_activity", "channel", "handoff_pending"}`, methods `get` / `set` (TTL from settings) / `delete` / `close`, every op in try/except with a module-level `_warned` flag (single warning, then silent no-op). Singleton getter `get_cache()` + `close_cache()` |
| `src/oneclaro/session_store.py` | `__init__` accepts optional `cache` (defaults to module-level cache). Read-through: `get_status` / `get_history` hit cache first, fall back to DB. Write-through: `get_or_create` (create + refresh), `update_context`, `append_history`, `set_handoff` refresh the cache key right after commit; `deactivate` deletes the key after commit. DB remains source of truth — cache is never written when the commit fails |
| `src/main.py` | Lifespan shutdown now calls `close_cache()` (only change to this file) |
| `requirements.txt` | Added `redis>=5.0,<7.0` (installed: redis 6.4.0) |
| `docker-compose.yml` | `oneclaro-backend` environment gains `REDIS_URL: "redis://redis:6379/0"` (nothing else changed) |
| `tests/test_redis_cache.py` (new) | 10 unit tests: FakeCache (in-memory) injected into `SessionStore` with a fake async DB — no live Redis, no DB needed |
| `TRACK-C-REDIS-CACHE-STATUS.md` (new) | This document |

## Cache Key Design

```
session:hot:{session_id}  ->  {"context": {...}, "last_intent": ..., "last_activity": <iso>, "channel": ..., "handoff_pending": bool}
```

One key per session. `handoff_pending` is included so `get_status` served
from cache is never stale on handoff state. SET carries
`REDIS_CACHE_TTL_SECONDS` (1800s) as the expiration.

## Graceful Degradation

Every Redis operation (`get`/`set`/`delete`/`close` and client creation) is
wrapped in `try/except`. On failure the module logs a single warning
("Redis cache unavailable, continuing without cache") and returns `None`
or no-ops; the flag prevents log spam. Reads fall through to the DB, writes
simply skip the cache refresh — behavior identical to pre-Track-C.

## Tests Added

- `append_history` / `update_context` / `set_handoff` / `get_or_create`
  (create path) write the cache payload after a successful DB commit
- `get_status` / `get_history` served entirely from cache (fake DB raises
  if touched); fallback to DB on cache miss
- `deactivate` deletes the cache key after commit
- DB commit failure ⇒ cache is NOT written (stale state preserved)
- `Redis.from_url` patched to raise ⇒ `get_cache().get("x")` returns `None`
  (graceful degradation), `set`/`delete`/`close` no-op

## Verification

- `python -m pytest tests/ -q` → **1 failed, 69 passed in 3.27s**
  - Only failure: `tests/test_identity_prism_contract.py::TestIdentityPrismContract::test_prism_mock_register_user` — pre-existing, unrelated to Track C
  - All previously passing tests keep passing; all 10 new tests pass
- Live Redis check (Redis up at localhost:6379):
  `python -c "import asyncio; from src.oneclaro.cache import get_cache; print(asyncio.run(get_cache().get('session-default')))"` → prints `None` without crashing
- Live round-trip smoke test: `set` → `get` returns payload, `delete` → `get` returns `None`
- TTL verified on a live key: `TTL session:hot:session-ttl-test` → `1800`

## Deviations

- Cache payload includes `handoff_pending` in addition to the four required
  fields (`context`, `last_intent`, `last_activity`, `channel`) so cached
  `get_status` responses reflect handoff state accurately.
- `get_or_create` refreshes the cache key on both create and every
  existing-record lookup (keeps the hot window alive for active sessions).
- `tests/` baseline note: the suite collected 60 tests before this track
  (1 pre-existing failure); 10 new tests bring the total to 70.
- No docker containers restarted; no changes outside the files listed above.