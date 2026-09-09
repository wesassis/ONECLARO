"""
OpenRouter Cloud AI Client with Guardrails & Resilient Telecom Fallbacks.

Connects directly to OpenRouter API (https://openrouter.ai/api/v1) for intent
classification, contextual analysis, and customer interaction.
"""
import json
import logging
from typing import Optional
import httpx

from src.oneclaro.config import settings
from src.oneclaro.prompts import SYSTEM_PROMPT
from src.oneclaro.schemas import LLMIntentOutput
from src.oneclaro.guardrails import AIGuardrails
from src.oneclaro.intent_engine import PCEU_INTENT_MAP, PCEU_INTENTS

logger = logging.getLogger(__name__)


class OpenRouterClient:
    """Enterprise client for OpenRouter Cloud AI with strict guardrails."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        timeout: Optional[float] = None,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
    ):
        raw_url = base_url or settings.OPENROUTER_BASE_URL or settings.LM_STUDIO_URL
        if not raw_url or not raw_url.strip() or not raw_url.startswith("http"):
            raw_url = "https://openrouter.ai/api/v1"
        self.base_url = raw_url.rstrip("/")

        self.timeout = timeout if timeout is not None else (settings.OPENROUTER_TIMEOUT or settings.LM_STUDIO_TIMEOUT or 8.0)
        self.api_key = api_key or settings.OPENROUTER_API_KEY or settings.LM_STUDIO_API_KEY
        self.model = model or settings.OPENROUTER_MODEL or settings.LM_STUDIO_MODEL or "qwen/qwen-2.5-7b-instruct"

    async def classify_intent(self, message: str) -> Optional[LLMIntentOutput]:
        """Classifies intent using OpenRouter AI with strict guardrails and fail-safe fallback."""
        if not message or not message.strip():
            return None

        # 1. INPUT GUARDRAILS: Prompt injection prevention & PII masking
        sanitized_msg, is_safe, reason = AIGuardrails.sanitize_input(message)
        if not is_safe:
            logger.warning("AI Input Guardrail triggered: %s", reason)
            return LLMIntentOutput(
                intent="out_of_scope",
                confidence=1.0,
                extracted_entities={"guardrail_violation": reason}
            )

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": sanitized_msg},
            ],
            "temperature": 0.1,
            "max_tokens": 256,
            "response_format": {"type": "json_object"},
        }

        headers = {
            "Content-Type": "application/json",
            "HTTP-Referer": "https://oneclaro.claro.com.br",
            "X-Title": "ONECLARO AI Copilot",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        effective_timeout = max(0.5, float(self.timeout or 8.0))
        endpoint = f"{self.base_url}/chat/completions" if not self.base_url.endswith("/chat/completions") else self.base_url

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(effective_timeout, connect=min(3.0, effective_timeout))) as client:
                resp = await client.post(
                    endpoint,
                    json=payload,
                    headers=headers,
                )
                resp.raise_for_status()
                data = resp.json()
                raw = data["choices"][0]["message"]["content"]

                # 2. OUTPUT GUARDRAILS: Competitor filtering & safety validation
                validated_raw, is_valid, out_reason = AIGuardrails.validate_output(raw, "intent_classification")
                if not is_valid:
                    logger.warning("AI Output Guardrail violation: %s", out_reason)
                    return None

                parsed = json.loads(validated_raw)
                
                # Normalize intent using canonical PCEU map
                raw_intent = parsed.get("intent", "general_inquiry")
                canonical_intent = PCEU_INTENT_MAP.get(raw_intent, raw_intent)
                parsed["intent"] = canonical_intent

                return LLMIntentOutput(**parsed)
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPStatusError, httpx.RequestError) as e:
            logger.info("OpenRouter AI service unavailable/timeout (%s). Engaging deterministic ELSE fallback.", type(e).__name__)
            return None
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as e:
            logger.warning("OpenRouter returned unparseable output (%s). Engaging deterministic ELSE fallback.", e)
            return None


# Backward-compatible alias
LmStudioClient = OpenRouterClient
