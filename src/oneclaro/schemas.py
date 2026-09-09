from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime


class UserMessage(BaseModel):
    session_id: str
    channel: str
    content: str
    metadata: Optional[dict] = None


class IntentPayload(BaseModel):
    intent: str
    confidence: float
    entities: dict = {}


class LLMIntentOutput(BaseModel):
    intent: Literal[
        "support_technical",
        "billing_dispute",
        "plan_change",
        "cross_channel_handoff",
        "out_of_scope",
        "general_inquiry",
    ]
    confidence: float = Field(ge=0.0, le=1.0)
    extracted_entities: dict = {}


class RoutingIntent(BaseModel):
    session_id: str
    channel: str
    original_content: str
    intent: IntentPayload
    context: dict = {}


class AIResponse(BaseModel):
    session_id: str
    reply: str
    confidence: float
    intent_used: str
    context_updated: dict = {}
    handoff_required: bool = False
    handoff_reason: Optional[str] = None


class ChatHistoryRequest(BaseModel):
    session_id: str
    limit: int = 50
    before_timestamp: Optional[datetime] = None


class ChatHistoryEntry(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    channel: str
    intent: Optional[str] = None
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    session_id: str
    entries: list[ChatHistoryEntry]
    total: int


class ContextUpdate(BaseModel):
    session_id: str
    key: str
    value: object


class HandoffQueueItem(BaseModel):
    session_id: str
    reason: str
    context_snapshot: dict
    created_at: datetime
    handled: bool = False


class SessionStatus(BaseModel):
    session_id: str
    active: bool
    channel: str
    current_intent: Optional[str] = None
    handoff_pending: bool = False
    context: dict = {}
    last_activity: datetime


class IngestRequest(BaseModel):
    session_id: str
    channel: str = "web"
    user_id: Optional[str] = None
    external_ref: Optional[str] = None
    context: dict = {}
    last_intent: Optional[str] = None
    metadata: dict = {}


class IngestResponse(BaseModel):
    shadow_id: str
    session_id: str
    channel: str
    journey_start: datetime
    status: str = "ingested"


class ActiveTicket(BaseModel):
    id: str
    subject: str
    status: str
    priority: str = "medium"
    created_at: datetime
    updated_at: datetime


class SessionDetailResponse(BaseModel):
    session_id: str
    channel: str
    active: bool
    current_intent: Optional[str] = None
    handoff_pending: bool = False
    context: dict = {}
    journey_start: datetime
    last_activity: datetime
    active_ticket: Optional[ActiveTicket] = None
    ai_summary: Optional[str] = None


class JourneyShadowRecord(BaseModel):
    id: str
    session_id: str
    channel: str
    user_id: Optional[str] = None
    context: dict = {}
    last_intent: Optional[str] = None
    handoff_pending: bool = False
    active_ticket_id: Optional[str] = None
    active_ticket_status: Optional[str] = None
    metadata: dict = {}
    created_at: datetime
    updated_at: datetime


class UserContext(BaseModel):
    user_id: str
    last_channel: str
    current_intent: str
    context_metadata: dict
    updated_at: datetime


class KPIMetric(BaseModel):
    value: float
    timestamp: datetime
    sample_size: int


class KPIMetricsResponse(BaseModel):
    ces: KPIMetric
    fcr: KPIMetric
    consistency_score: KPIMetric
    nps: KPIMetric
    cost_per_contact: KPIMetric
    ttm: KPIMetric

