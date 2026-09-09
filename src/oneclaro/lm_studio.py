import json
import logging
from typing import Optional
import httpx

from src.oneclaro.config import settings
from src.oneclaro.prompts import SYSTEM_PROMPT
from src.oneclaro.schemas import LLMIntentOutput

logger = logging.getLogger(__name__)


class LmStudioClient:
    def __init__(self, base_url: Optional[str] = None, timeout: Optional[int] = None, api_key: Optional[str] = None, model: Optional[str] = None):
        self.base_url = (base_url or settings.LM_STUDIO_URL).rstrip("/")
        self.timeout = timeout if timeout is not None else settings.LM_STUDIO_TIMEOUT
        self.api_key = api_key or settings.LM_STUDIO_API_KEY
        self.model = model or settings.LM_STUDIO_MODEL

    async def classify_intent(self, message: str) -> Optional[LLMIntentOutput]:
        if not self.base_url or not self.base_url.startswith("http"):
            return None
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": message},
            ],
            "temperature": 0.1,
            "max_tokens": 256,
            "response_format": {"type": "json_object"},
        }

        headers = {}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        try:
            from urllib.parse import urlparse
            import socket
            parsed_url = urlparse(self.base_url)
            if parsed_url.hostname and parsed_url.port:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    s.settimeout(0.05)
                    s.connect((parsed_url.hostname, parsed_url.port))
        except Exception as e:
            logger.warning("LM Studio server offline (%s). Falling back to keyword engine.", e)
            return None

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(0.05, connect=0.05)) as client:
                resp = await client.post(
                    f"{self.base_url}/v1/chat/completions",
                    json=payload,
                    headers=headers,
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