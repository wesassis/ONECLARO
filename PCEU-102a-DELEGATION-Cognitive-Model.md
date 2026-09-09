# DELEGATION: PCEU-102a - Cognitive Model Integration (Gemma 3 4B via LM Studio)

**Assigned to:** IA/ML Specialist Agent (2346fe51-f204-4d96-8312-55819e4d75c0)
**Parent Task:** [ATRAAA-75](/ATRAAA/issues/ATRAAA-75) - PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Replace the heuristic keyword-based `IntentEngine` with an asynchronous HTTP client hitting a local LM Studio instance serving Gemma 3 4B on port 1234 (or custom port via env var).

## Scope

1. **Async HTTP Client** - Replace `src/oneclaro/intent_engine.py` classify() method. Create an `LmStudioClient` class that:
   - Sends POST requests to `http://localhost:1234/v1/chat/completions`
   - Uses environment variable `LM_STUDIO_URL` with default `http://localhost:1234`
   - Handles timeouts, connection errors, and fallback gracefully
   - Uses `httpx.AsyncClient` for async operation

2. **Pydantic Output Schemas** - Update `src/oneclaro/schemas.py` to add:
   - `LLMIntentOutput(BaseModel)` with fields:
     - `intent`: str (enum: `support_technical`, `billing_dispute`, `cross_channel_handoff`, `general_inquiry`)
     - `confidence`: float (0.0 to 1.0)
     - `extracted_entities`: dict (keys like `account_id`, `router_mac`, `phone_number`)

3. **System Prompt Templates** - Create `src/oneclaro/prompts.py` with strict system prompts that:
   - Enforce JSON-only output (no conversational fluff)
   - Include the enum of valid intents
   - Provide few-shot examples
   - Discourage hallucination of entity values

4. **Fallback Logic** - When LM Studio is unreachable:
   - Log the failure
   - Fall back to the existing keyword-based classification
   - Set `model: "fallback_keyword"` in the response metadata

5. **Update FastAPI Endpoint** - Update `src/main.py` `/v1/chat/message` to:
   - Use `LmStudioClient` for intent detection
   - Pass the LLM output (with keyword fallback) through the pipeline

## Files to Modify

- `src/oneclaro/intent_engine.py` - Major rewrite
- `src/oneclaro/schemas.py` - Add LLM output schema
- `src/oneclaro/prompts.py` - New file for system prompts
- `src/oneclaro/config.py` - Add `LM_STUDIO_URL` setting
- `src/main.py` - Update `/v1/chat/message` endpoint

## Acceptance Criteria

- [ ] POST /v1/chat/message triggers async LM Studio call and returns validated Pydantic JSON
- [ ] Structured output matches schema with `intent`, `confidence`, `extracted_entities`
- [ ] Graceful fallback to keyword engine when LM Studio is down
- [ ] End-to-end latency < 3s total for LLM path
- [ ] All existing tests still pass

## Dependencies

- Requires LM Studio running locally with Gemma 3 4B model loaded
- Port configurable via `LM_STUDIO_URL` env var