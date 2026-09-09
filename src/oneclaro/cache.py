"""
Redis hot-session cache layer for ONECLARO.
Track C: Redis Stack — hot session, temporary context.

Cache-aside wrapper around redis.asyncio.Redis with graceful degradation:
a Redis outage must never break chat. Every operation is wrapped in
try/except; failures log a single warning (module-level flag) and no-op.
"""

import asyncio
import json
import logging
from typing import Optional

from redis.asyncio import Redis

from src.oneclaro.config import settings

logger = logging.getLogger(__name__)

CACHE_KEY_PREFIX = "session:hot"

_warned = False


def _warn_once(exc: Exception) -> None:
    global _warned
    if not _warned:
        logger.warning("Redis cache unavailable, continuing without cache: %s", exc)
        _warned = True


class RedisCache:
    """Thin async wrapper around redis.asyncio.Redis (lazy-connect)."""

    def __init__(self, url: Optional[str] = None):
        self._url = url or settings.REDIS_URL
        self._client: Optional[Redis] = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def _ensure_client(self) -> Redis:
        loop = asyncio.get_running_loop()
        if self._client is None or self._loop is not loop:
            self._loop = loop
            self._client = Redis.from_url(
                self._url,
                decode_responses=True,
                socket_timeout=0.05,
                socket_connect_timeout=0.05,
            )
        return self._client

    def _key(self, session_id: str) -> str:
        return f"{CACHE_KEY_PREFIX}:{session_id}"

    async def get(self, session_id: str) -> Optional[dict]:
        try:
            raw = await self._ensure_client().get(self._key(session_id))
            if raw is None:
                return None
            payload = json.loads(raw)
            return payload if isinstance(payload, dict) else None
        except Exception as exc:
            _warn_once(exc)
            return None

    async def set(self, session_id: str, payload: dict) -> None:
        try:
            await self._ensure_client().set(
                self._key(session_id),
                json.dumps(payload, default=str),
                ex=settings.REDIS_CACHE_TTL_SECONDS,
            )
        except Exception as exc:
            _warn_once(exc)

    async def delete(self, session_id: str) -> None:
        try:
            await self._ensure_client().delete(self._key(session_id))
        except Exception as exc:
            _warn_once(exc)

    async def close(self) -> None:
        try:
            if self._client is not None:
                await self._client.aclose()
                self._client = None
        except Exception as exc:
            _warn_once(exc)


_cache: Optional[RedisCache] = None


def get_cache() -> RedisCache:
    """Return the shared module-level cache instance (lazy singleton)."""
    global _cache
    if _cache is None:
        _cache = RedisCache()
    return _cache


async def close_cache() -> None:
    """Close the shared cache instance (FastAPI lifespan shutdown)."""
    global _cache
    if _cache is not None:
        await _cache.close()
        _cache = None