import json
import logging
from typing import Optional
import httpx

from src.oneclaro.config import settings
from src.oneclaro.prompts import SYSTEM_PROMPT
from src.oneclaro.schemas import LLMIntentOutput

logger = logging.getLogger(__name__)


class LmStudioClient:
    def __init__(self, base_url: Optional[str] = None, timeout: Optional[int] = None):
        self.base_url = (base_url or settings.LM_STUDIO_URL).rstrip("/")
        self.timeout = timeout or settings.LM_STUDIO_TIMEOUT

    async def classify_intent(self, message: str) -> Optional[LLMIntentOutput]:
        payload = {
            "model": "gemma-3-4b-it",
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": message},
            ],
            "temperature": 0.1,
            "max_tokens": 256,
            "response_format": {"type": "json_object"},
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(
                    f"{self.base_url}/v1/chat/completions",
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
                raw = data["choices"][0]["message"]["content"]
                parsed = json.loads(raw)
                return LLMIntentOutput(**parsed)
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPStatusError) as e:
            logger.warning("LM Studio unavailable (%s). Falling back to keyword engine.", e)
            return None
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as e:
            logger.warning("LM Studio returned unparseable output (%s). Falling back.", e)
            return None