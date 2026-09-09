# TRACK-A Status — Backend AI Intent Engine Fixes

**Date:** 2026-09-02
**Owner:** Backend AI Agent
**Status:** DONE — All tasks implemented and verified

## Summary

Track A of the CLARA (ONECLARO) platform: fixed the Intent Engine so all 6 SPEC-mandated intents (`support_technical`, `billing_dispute`, `plan_change`, `cross_channel_handoff`, `out_of_scope`, `general_inquiry`) flow end-to-end — through the LLM classifier, the keyword fallback, and the reset-demo seeding.

## What Was Fixed

### 1. LLM intent schema (main bug)
`src/oneclaro/schemas.py` — `LLMIntentOutput.intent` Literal only allowed 4 intents. When the LLM (OpenRouter, via `src/oneclaro/lm_studio.py` + `src/oneclaro/prompts.py`) correctly returned `plan_change` or `out_of_scope`, Pydantic validation failed, the result was dropped, and the code silently fell back to keyword matching. Added `"plan_change"` and `"out_of_scope"` to the Literal — all 6 intents now validate.

### 2. Intent resolution wiring verified
`src/main.py` `_resolve_intent()`:
- LLM path: `llm_result.intent in PCEU_INTENTS` — `PCEU_INTENTS` in `src/oneclaro/intent_engine.py` already contains all 6 intents, so LLM outputs for all 6 now pass.
- Keyword fallback: `IntentEngine.classify` + `PCEU_INTENT_MAP` already mapped `plan_change` and `out_of_scope` correctly.

### 3. Cross-channel keyword fallback added
`src/oneclaro/intent_engine.py`:
- Added `cross_channel` keyword set to `INTENT_MAP` (e.g. "falei no whatsapp", "falei pelo whatsapp", "conversei no/pelo whatsapp", "mandei mensagem no whatsapp", "liguei antes/para", "liguei na claro", "liguei no 106").
- Added `"cross_channel": "cross_channel_handoff"` to `PCEU_INTENT_MAP`.
- `REPLY_MAP["cross_channel_handoff"]` already existed ("Vi que você já conversou conosco em outro canal...") — no change needed.

### 4. Reset-demo seeding gaps fixed
`src/main.py` `reset_demo()` — the endpoint deleted 6 sessions but only re-seeded 4. Added two INSERT seeds in the same style as the existing ones (raw SQL via `db.execute(text(...))`, `json.dumps` context, same user UUID `793f3803-0aab-45c8-b0ac-586d088866f4`):
- `session-general` — web channel, `general_inquiry`, active, 2-message history, context plan "Claro Fibra 500MB" / tenure "38 meses".
- `session-whatsapp` — whatsapp channel, `general_inquiry`, active, 2-message history.

### 5. Tests added
`tests/test_intent_engine_complete.py` (5 unit tests, no live DB):
- `test_llm_intent_output_accepts_all_six_intents`
- `test_keyword_classifier_plan_change`
- `test_keyword_classifier_out_of_scope`
- `test_cross_channel_keyword_fallback`
- `test_reset_demo_seeds_all_sessions` (static/structural regex check on `src/main.py` for all 6 session ids in INSERT blocks)

## Files Changed

| File | Change |
|---|---|
| `src/oneclaro/schemas.py` | Extended `LLMIntentOutput.intent` Literal to all 6 intents |
| `src/oneclaro/intent_engine.py` | Added `cross_channel` keywords to `INTENT_MAP` + mapping in `PCEU_INTENT_MAP` |
| `src/main.py` | Added `session-general` and `session-whatsapp` seeds to `reset_demo()` |
| `tests/test_intent_engine_complete.py` | New test file (5 tests) |
| `TRACK-A-BACKEND-AI-STATUS.md` | This document |

## Verification

- `python -m pytest tests/ -q` → **59 passed, 1 failed** (baseline was 54 passed, 1 failed; the failing `test_identity_prism_contract.py::test_prism_mock_register_user` is a pre-existing Prism mock issue, left untouched).
- All 5 new tests pass.
- Smoke test against running backend: `POST http://localhost:8000/v1/admin/reset-demo` → `{"success": true, "message": "Database successfully re-seeded for demo state"}`.
  - Note: the running container executes the pre-change code (containers were not restarted per instructions), so the live DB shows only the 4 original seeds; the new seeds take effect on the next deploy/restart.

## Deviations

- None in code behavior. The optional live-DB smoke test of the new seeds could not show `session-general`/`session-whatsapp` because the running docker container still runs the old code and restarting/modifying containers was explicitly out of scope.
