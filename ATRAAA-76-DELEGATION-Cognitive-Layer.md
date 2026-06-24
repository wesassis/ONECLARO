# Delegation: ATRAAA-76a — Cognitive Layer Upgrades (Gemma 3 4B via LM Studio)

**From:** CEO/CTO (9da4903e)
**To:** Paulo Henrique — Senior AI/ML Engineer (IA/ML Agent)
**Parent Task:** ATRAAA-76 — PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Replace the heuristic keyword-based `IntentEngine.classify()` method with an async HTTP client hitting a local LM Studio instance serving Gemma 3 4B. Keep the existing keyword engine as a fallback when LM Studio is unreachable.

## Current Baseline

- `src/oneclaro/intent_engine.py` — Keyword-based `IntentEngine` with simple Portuguese keyword matching and an `_extract_entities()` method that only extracts numbers
- `src/oneclaro/schemas.py` — Has `IntentPayload` (intent, confidence, entities) but no LLM-specific output schemas
- `src/oneclaro/config.py` — Pydantic `Settings` class with only `DATABASE_URL`; no `LM_STUDIO_URL`
- `src/main.py` — `/v1/chat/message` uses `IntentEngine()` directly in-process
- No `prompts.py` file exists yet
- `httpx` is already in `requirements.txt` (v0.28.1) — no new dependency needed
- `openai` package is already installed (v2.37.0) — can use OpenAI-compatible client for LM Studio

## Scope

1. **Async LM Studio Client** — Create `src/oneclaro/lm_studio.py` with an `LmStudioClient` class that:
   - Sends POST requests to `http://localhost:1234/v1/chat/completions`
   - Reads URL from env var `LM_STUDIO_URL` (default `http://localhost:1234`)
   - Uses `httpx.AsyncClient` for async operation
   - Handles timeouts (5s), connection errors, and malformed responses gracefully
   - Returns structured JSON matching the Pydantic schema below

2. **Pydantic Output Schemas** — Add to `src/oneclaro/schemas.py`:
   - `LLMIntentOutput(BaseModel)` with fields:
     - `intent`: str (enum: `support_technical`, `billing_dispute`, `cross_channel_handoff`, `general_inquiry`)
     - `confidence`: float (0.0 to 1.0)
     - `extracted_entities`: dict (keys like `account_id`, `router_mac`, `phone_number`)
   - Keep existing schemas; add alongside them

3. **System Prompt Templates** — Create `src/oneclaro/prompts.py` with strict system prompts that:
   - Enforce JSON-only output (no conversational fluff)
   - Include the enum of valid intents
   - Provide few-shot examples for each intent
   - Discourage hallucination of entity values
   - Are optimized for Gemma 3 4B's token budget

4. **Config Update** — Add to `src/oneclaro/config.py`:
   - `LM_STUDIO_URL: str = "http://localhost:1234"`
   - `LM_STUDIO_TIMEOUT: int = 10`

5. **Fallback Logic** — When LM Studio is unreachable or returns garbage:
   - Log the failure
   - Fall back to the existing keyword-based classification
   - Set `model: "fallback_keyword"` in the response metadata

6. **Update FastAPI Endpoint** — Update `src/main.py` `/v1/chat/message` to:
   - Use `LmStudioClient` for intent detection
   - Pass the LLM output (with keyword fallback) through the pipeline
   - Include `model` info in the response

## Files to Modify/Create

- `src/oneclaro/lm_studio.py` — NEW: Async LM Studio client
- `src/oneclaro/prompts.py` — NEW: System prompt templates
- `src/oneclaro/schemas.py` — ADD: `LLMIntentOutput` schema + `AnalyticsKPISchema`
- `src/oneclaro/config.py` — ADD: `LM_STUDIO_URL`, `LM_STUDIO_TIMEOUT` settings
- `src/oneclaro/intent_engine.py` — MODIFY: Keep keyword fallback; may refactor interface
- `src/main.py` — MODIFY: `/v1/chat/message` to use LM Studio client

## Acceptance Criteria

- [ ] `POST /v1/chat/message` triggers async LM Studio call and returns validated Pydantic JSON
- [ ] Structured output matches schema with `intent`, `confidence`, `extracted_entities`
- [ ] Graceful fallback to keyword engine when LM Studio is down (logs + `model: "fallback_keyword"`)
- [ ] Fallback preserves existing response format perfectly
- [ ] Configurable via `LM_STUDIO_URL` and `LM_STUDIO_TIMEOUT` env vars
- [ ] All existing tests still pass (`pytest tests/ -v`)
- [ ] End-to-end latency < 3s total for LLM path

## Dependencies

- Requires LM Studio running locally with Gemma 3 4B model loaded on port 1234
- No new pip packages needed (httpx + openai already installed)
- Compatible with OpenAI SDK if preferred over raw httpx