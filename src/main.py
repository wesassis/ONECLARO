import uuid
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession

from src.oneclaro.db import get_session
from src.oneclaro.intent_engine import IntentEngine, PCEU_INTENTS, PCEU_INTENT_MAP, REPLY_MAP
from src.oneclaro.lm_studio import LmStudioClient
from src.oneclaro.session_store import SessionStore
from src.oneclaro.journey_store import JourneyStore
from src.oneclaro.schemas import (
    UserMessage,
    AIResponse,
    ChatHistoryRequest,
    ChatHistoryResponse,
    ChatHistoryEntry,
    IngestRequest,
    IngestResponse,
    KPIMetricsResponse,
    UserContext,
)
from src.oneclaro.config import settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    analytics = None
    if settings.DUCKDB_ENABLED:
        from src.oneclaro.analytics import AnalyticsEngine
        try:
            analytics = AnalyticsEngine(settings.DATABASE_URL)
            analytics.initialize()
            app.state.analytics = analytics
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("DuckDB analytics disabled: %s", exc)
            app.state.analytics = None
    else:
        app.state.analytics = None
    yield
    if analytics is not None:
        analytics.close()


app = FastAPI(
    title="ONECLARO Shadow Layer Backend",
    version="0.2.0",
    description="Orchestration layer for Claro business needs (Sales, Support, Finance) — Cognitive + Analytics enabled",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    return {
        "status": "online",
    }


@app.post("/ingest", response_model=IngestResponse, status_code=201)
@app.post("/v1/ingest", response_model=IngestResponse, status_code=201)
async def ingest(payload: IngestRequest, db: AsyncSession = Depends(get_session)):
    journey_store = JourneyStore(db)
    session_store = SessionStore(db)

    uid = uuid.UUID(payload.user_id) if payload.user_id else uuid.uuid4()

    record = await journey_store.ingest(
        user_id=uid,
        channel=payload.channel,
        event="ingest",
        context=payload.context,
        last_intent=payload.last_intent,
        metadata=payload.metadata,
    )

    await session_store.get_or_create(payload.session_id, payload.channel)
    if payload.last_intent:
        session_record = await session_store.get_or_create(payload.session_id, payload.channel)
        session_record.last_intent = payload.last_intent
        await db.commit()
    if payload.context:
        for k, v in payload.context.items():
            await session_store.update_context(payload.session_id, k, v)

    return IngestResponse(
        shadow_id=str(record.user_id),
        session_id=payload.session_id,
        channel=payload.channel,
        journey_start=record.updated_at,
        status="ingested",
    )


@app.get("/context/{user_id}", response_model=UserContext)
async def get_context(user_id: str, db: AsyncSession = Depends(get_session)):
    journey_store = JourneyStore(db)
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")

    record = await journey_store.get(uid)
    if not record:
        raise HTTPException(status_code=404, detail="User context not found")

    return UserContext(
        user_id=str(record.user_id),
        last_channel=record.last_channel,
        current_intent=record.current_intent,
        context_metadata=record.context_metadata or {},
        updated_at=record.updated_at,
    )


@app.get("/next-best-action/{user_id}")
async def next_best_action(user_id: str, db: AsyncSession = Depends(get_session)):
    journey_store = JourneyStore(db)
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")

    record = await journey_store.get(uid)
    if not record:
        raise HTTPException(status_code=404, detail="User context not found")

    intent = record.current_intent
    action = "SUPPORT_LINE_DIRECT"
    confidence = 0.95
    summary = "Standard assistance"

    if intent == "billing" or intent == "billing_dispute":
        action = "BILLING_PROMO_FIBER"
        confidence = 0.92
        summary = "Offer retention plan"
    elif intent == "support" or intent == "support_technical":
        action = "RESET_ROUTER_REMOTE"
        confidence = 0.88
        summary = "Trigger remote router restart"

    return {
        "user_id": str(record.user_id),
        "recommended_action": action,
        "confidence": confidence,
        "context_summary": summary,
    }


async def _resolve_intent(message: UserMessage) -> tuple[str, float, str]:
    lm_client = LmStudioClient()
    llm_result = await lm_client.classify_intent(message.content)
    if llm_result is not None and llm_result.intent in PCEU_INTENTS:
        pceu_intent = llm_result.intent
        confidence = llm_result.confidence
        for k, v in llm_result.extracted_entities.items():
            if v is not None:
                message.metadata = message.metadata or {}
                message.metadata[k] = v
        return pceu_intent, confidence, "lm_studio"
    engine = IntentEngine()
    routed = engine.route(message)
    intent_name = routed.intent.intent
    mapped = PCEU_INTENT_MAP.get(intent_name, intent_name)
    return mapped, routed.intent.confidence, "fallback_keyword"


@app.post("/v1/chat/message", response_model=AIResponse)
async def process_message(message: UserMessage, db: AsyncSession = Depends(get_session)):
    session_store = SessionStore(db)

    await session_store.get_or_create(message.session_id, message.channel)
    intent, confidence, model = await _resolve_intent(message)

    routed = IntentEngine().route(message)
    routed.intent.intent = intent
    routed.intent.confidence = confidence

    response = IntentEngine().generate_response(routed, model=model)

    entry = {
        "id": f"msg-{message.session_id}-{datetime.now(timezone.utc).timestamp()}",
        "session_id": message.session_id,
        "role": "user",
        "content": message.content,
        "channel": message.channel,
        "intent": intent,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await session_store.append_history(message.session_id, entry)

    reply_entry = {
        "id": f"msg-{message.session_id}-reply-{datetime.now(timezone.utc).timestamp()}",
        "session_id": message.session_id,
        "role": "assistant",
        "content": response.reply,
        "channel": message.channel,
        "intent": intent,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await session_store.append_history(message.session_id, reply_entry)

    if response.handoff_required:
        await session_store.set_handoff(message.session_id, True, response.handoff_reason)

    session_record = await session_store.get_or_create(message.session_id, message.channel)
    session_record.last_intent = intent
    await db.commit()

    return response


@app.post("/v1/chat/history", response_model=ChatHistoryResponse)
async def get_history(request: ChatHistoryRequest, db: AsyncSession = Depends(get_session)):
    session_store = SessionStore(db)
    entries_raw = await session_store.get_history(request.session_id, request.limit)
    entries = []
    for e in entries_raw:
        created_dt = datetime.fromisoformat(e["created_at"]) if isinstance(e["created_at"], str) else e["created_at"]
        entries.append(
            ChatHistoryEntry(
                id=e["id"],
                session_id=e["session_id"],
                role=e["role"],
                content=e["content"],
                channel=e["channel"],
                intent=e.get("intent"),
                created_at=created_dt,
            )
        )
    return ChatHistoryResponse(session_id=request.session_id, entries=entries, total=len(entries))


@app.get("/v1/chat/session/{session_id}")
async def get_session_by_id(session_id: str, db: AsyncSession = Depends(get_session)):
    session_store = SessionStore(db)
    status = await session_store.get_status(session_id)
    if not status:
        raise HTTPException(status_code=404, detail="Session not found")
    return status.model_dump()


@app.get("/api/analytics/kpis", response_model=KPIMetricsResponse)
async def get_kpis():
    analytics = getattr(app.state, "analytics", None)
    if analytics is None:
        raise HTTPException(status_code=503, detail="Analytics engine not available")
    return analytics.compute_kpis()