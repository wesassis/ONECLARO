from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from src.oneclaro.models import SessionRegistry
from src.oneclaro.schemas import SessionStatus
from src.oneclaro.cache import get_cache


class SessionStore:
    """Session registry persistence with a Redis hot-session cache-aside layer.

    DB is the source of truth. Cache reads are opportunistic; every write
    refreshes (or deletes, on deactivate) the cache key right after commit.
    """

    def __init__(self, db: AsyncSession, cache=None):
        self.db = db
        self.cache = cache if cache is not None else get_cache()

    def _payload_for(self, record: SessionRegistry) -> dict:
        return {
            "context": record.context or {},
            "last_intent": record.last_intent,
            "last_activity": (
                record.last_activity.isoformat() if record.last_activity else None
            ),
            "channel": record.channel,
            "handoff_pending": bool(record.handoff_pending),
        }

    async def _cache_set(self, session_id: str, record: SessionRegistry) -> None:
        await self.cache.set(session_id, self._payload_for(record))

    async def get_or_create(self, session_id: str, channel: str = "web") -> SessionRegistry:
        stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
        result = await self.db.execute(stmt)
        session_record = result.scalar_one_or_none()

        if not session_record:
            session_record = SessionRegistry(
                session_id=session_id,
                channel=channel,
                status="active",
                context={"history": []},
                started_at=datetime.now(timezone.utc),
                last_activity=datetime.now(timezone.utc),
            )
            self.db.add(session_record)
            await self.db.commit()
            await self.db.refresh(session_record)

        await self._cache_set(session_id, session_record)
        return session_record

    async def update_context(self, session_id: str, key: str, value: object) -> None:
        session_record = await self.get_or_create(session_id)
        ctx = dict(session_record.context or {})
        ctx[key] = value
        session_record.context = ctx
        session_record.last_activity = datetime.now(timezone.utc)
        await self.db.commit()
        await self._cache_set(session_id, session_record)

    async def append_history(self, session_id: str, entry: dict) -> None:
        session_record = await self.get_or_create(session_id)
        ctx = dict(session_record.context or {})
        history = list(ctx.get("history", []))
        history.append(entry)
        ctx["history"] = history
        session_record.context = ctx
        session_record.last_activity = datetime.now(timezone.utc)
        await self.db.commit()
        await self._cache_set(session_id, session_record)

    async def get_status(self, session_id: str) -> Optional[SessionStatus]:
        cached = await self.cache.get(session_id)
        if cached:
            last_activity = cached.get("last_activity")
            return SessionStatus(
                session_id=session_id,
                active=True,
                channel=cached.get("channel", "web"),
                current_intent=cached.get("last_intent"),
                handoff_pending=cached.get("handoff_pending", False),
                context=cached.get("context", {}),
                last_activity=(
                    datetime.fromisoformat(last_activity)
                    if last_activity
                    else datetime.now(timezone.utc)
                ),
            )

        stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
        result = await self.db.execute(stmt)
        session_record = result.scalar_one_or_none()

        if not session_record:
            return None

        # Map to SessionStatus schema
        return SessionStatus(
            session_id=session_record.session_id,
            active=(session_record.status == "active"),
            channel=session_record.channel,
            current_intent=session_record.last_intent,
            handoff_pending=session_record.handoff_pending,
            context=session_record.context,
            last_activity=session_record.last_activity,
        )

    async def get_history(self, session_id: str, limit: int = 50) -> list[dict]:
        cached = await self.cache.get(session_id)
        if cached:
            history = (cached.get("context") or {}).get("history", [])
            return history[-limit:]

        stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
        result = await self.db.execute(stmt)
        session_record = result.scalar_one_or_none()

        if not session_record or not session_record.context:
            return []

        history = session_record.context.get("history", [])
        return history[-limit:]

    async def set_handoff(self, session_id: str, pending: bool, reason: Optional[str] = None) -> None:
        session_record = await self.get_or_create(session_id)
        session_record.handoff_pending = pending
        if reason:
            session_record.handoff_reason = reason
        session_record.last_activity = datetime.now(timezone.utc)
        await self.db.commit()
        await self._cache_set(session_id, session_record)

    async def deactivate(self, session_id: str) -> None:
        stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
        result = await self.db.execute(stmt)
        session_record = result.scalar_one_or_none()

        if session_record:
            session_record.status = "inactive"
            session_record.ended_at = datetime.now(timezone.utc)
            session_record.last_activity = datetime.now(timezone.utc)
            await self.db.commit()
            await self.cache.delete(session_id)