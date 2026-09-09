import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from src.oneclaro.models import CustomerJourneyShadow, CrossChannelLedger


class JourneyStore:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def ingest(
        self,
        user_id: uuid.UUID,
        channel: str,
        event: str,
        context: Optional[dict] = None,
        last_intent: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> CustomerJourneyShadow:
        stmt = select(CustomerJourneyShadow).where(CustomerJourneyShadow.user_id == user_id)
        result = await self.db.execute(stmt)
        record = result.scalar_one_or_none()

        now = datetime.now(timezone.utc)
        previous_channel = None

        if record:
            previous_channel = record.last_channel
            record.last_channel = channel
            if last_intent:
                record.current_intent = last_intent
            if context:
                ctx = dict(record.context_metadata or {})
                ctx.update(context)
                record.context_metadata = ctx
            record.updated_at = now
        else:
            record = CustomerJourneyShadow(
                user_id=user_id,
                last_channel=channel,
                current_intent=last_intent or "unknown",
                context_metadata=context or {},
                updated_at=now,
            )
            self.db.add(record)

        # Write to CrossChannelLedger
        ledger_entry = CrossChannelLedger(
            user_id=user_id,
            source_channel=channel,
            target_channel=previous_channel,
            event_type=event,
            event_data=metadata or {},
            context_snapshot=record.context_metadata or {},
            created_at=now,
        )
        self.db.add(ledger_entry)

        await self.db.commit()
        await self.db.refresh(record)
        return record

    async def get(self, user_id: uuid.UUID) -> Optional[CustomerJourneyShadow]:
        stmt = select(CustomerJourneyShadow).where(CustomerJourneyShadow.user_id == user_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def update_context(self, user_id: uuid.UUID, key: str, value: object) -> None:
        record = await self.get(user_id)
        if record:
            ctx = dict(record.context_metadata or {})
            ctx[key] = value
            record.context_metadata = ctx
            record.updated_at = datetime.now(timezone.utc)
            await self.db.commit()

    async def set_active_ticket(self, user_id: uuid.UUID, ticket_id: str, ticket_status: str) -> None:
        record = await self.get(user_id)
        if record:
            record.paperclip_ticket_id = ticket_id
            record.active_contract_status = ticket_status
            record.updated_at = datetime.now(timezone.utc)
            await self.db.commit()

    async def clear_active_ticket(self, user_id: uuid.UUID) -> None:
        record = await self.get(user_id)
        if record:
            record.paperclip_ticket_id = None
            record.active_contract_status = None
            record.updated_at = datetime.now(timezone.utc)
            await self.db.commit()

    async def delete(self, user_id: uuid.UUID) -> bool:
        record = await self.get(user_id)
        if record:
            await self.db.delete(record)
            await self.db.commit()
            return True
        return False
