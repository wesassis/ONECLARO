import json
import logging
from typing import Optional
import httpx

from src.oneclaro.config import settings
from src.oneclaro.prompts import SYSTEM_PROMPT
from src.oneclaro.schemas import LLMIntentOutput
from src.oneclaro.guardrails import AIGuardrails

logger = logging.getLogger(__name__)


class LmStudioClient:
    def __init__(
        self,
        base_url: Optional[str] = None,
        timeout: Optional[float] = None,
        api_key: Optional[str] = None,
        model: Optional[str] = None
    ):
        raw_url = base_url or settings.LM_STUDIO_URL
        if not raw_url or not raw_url.strip() or not raw_url.startswith("http"):
            if settings.LM_STUDIO_API_KEY and (settings.LM_STUDIO_API_KEY.startswith("sk-or-") or "openrouter" in settings.LM_STUDIO_API_KEY):
                raw_url = "https://openrouter.ai/api"
            else:
                raw_url = "http://127.0.0.1:1234"
        self.base_url = raw_url.rstrip("/")
        self.timeout = timeout if timeout is not None else settings.LM_STUDIO_TIMEOUT
        self.api_key = api_key or settings.LM_STUDIO_API_KEY
        self.model = model or settings.LM_STUDIO_MODEL

    async def classify_intent(self, message: str) -> Optional[LLMIntentOutput]:
        """Classifies intent using AI with strict guardrails and fail-safe fallback."""
        if not message or not message.strip():
            return None

        # 1. INPUT GUARDRAILS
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

        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        # Socket probe for local IP:port only (skip probe for full domain names like openrouter.ai)
        try:
            from urllib.parse import urlparse
            import socket
            parsed_url = urlparse(self.base_url)
            if parsed_url.hostname and parsed_url.port and parsed_url.hostname in ["127.0.0.1", "localhost", "host.docker.internal"]:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    s.settimeout(0.05)
                    s.connect((parsed_url.hostname, parsed_url.port))
        except Exception as e:
            logger.debug("Local LM Studio socket probe skipped/unavailable: %s", e)

        # Execute call with timeout ceiling
        effective_timeout = max(0.05, float(self.timeout or 0.2))
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(effective_timeout, connect=min(0.2, effective_timeout))) as client:
                resp = await client.post(
                    f"{self.base_url}/v1/chat/completions",
                    json=payload,
                    headers=headers,
                )
                resp.raise_for_status()
                data = resp.json()
                raw = data["choices"][0]["message"]["content"]

                # 2. OUTPUT GUARDRAILS
                validated_raw, is_valid, out_reason = AIGuardrails.validate_output(raw, "intent_classification")
                if not is_valid:
                    logger.warning("AI Output Guardrail violation: %s", out_reason)
                    return None

                parsed = json.loads(validated_raw)
                return LLMIntentOutput(**parsed)
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPStatusError, httpx.RequestError) as e:
            logger.info("AI Service offline or timeout (%s). Engaging deterministic ELSE fallback.", type(e).__name__)
            return None
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as e:
            logger.warning("AI returned unparseable output (%s). Engaging deterministic ELSE fallback.", e)
            return None