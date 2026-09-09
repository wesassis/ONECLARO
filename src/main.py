"""
ONECLARO application entrypoint.
"""
import asyncio
import logging
import re
import uuid
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession

from src.oneclaro.db import get_session
from src.oneclaro.intent_engine import IntentEngine, PCEU_INTENTS, PCEU_INTENT_MAP, REPLY_MAP
from src.oneclaro.openrouter_client import OpenRouterClient
from src.oneclaro.guardrails import AIGuardrails, AIFallbackHandler
from src.oneclaro.session_store import SessionStore
from src.oneclaro.journey_store import JourneyStore
from src.oneclaro.repetition import RepetitionEngine, extract_facts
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
    SessionDetailResponse,
)
from src.oneclaro.config import settings

import httpx

logger = logging.getLogger(__name__)
from src.oneclaro.cache import close_cache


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
    await close_cache()


app = FastAPI(
    title="Clara — Memória do Relacionamento Claro",
    version="0.2.0",
    description="Plataforma de continuidade da jornada do cliente: conta uma vez, a Claro não se esquece.",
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
    # 1. Input Guardrails: PII masking and prompt injection detection
    sanitized_msg, is_safe, reason = AIGuardrails.sanitize_input(message.content)
    message.content = sanitized_msg
    if not is_safe:
        logger.warning("AI Input Guardrail triggered: %s", reason)
        return "out_of_scope", 1.0, "guardrail_rejected"

    ai_client = OpenRouterClient()
    llm_result = await ai_client.classify_intent(message.content)
    if llm_result is not None and llm_result.intent in PCEU_INTENTS:
        pceu_intent = llm_result.intent
        confidence = llm_result.confidence
        for k, v in llm_result.extracted_entities.items():
            if v is not None:
                message.metadata = message.metadata or {}
                message.metadata[k] = v
        logger.info("AI intent resolved via OpenRouter: %s (%.2f)", pceu_intent, confidence)
        return pceu_intent, confidence, "openrouter"
    engine = IntentEngine()
    routed = engine.route(message)
    intent_name = routed.intent.intent
    mapped = PCEU_INTENT_MAP.get(intent_name, intent_name)
    await asyncio.sleep(0.05)
    logger.info("AI intent resolved via keyword fallback: %s (%.2f)", mapped, routed.intent.confidence)
    return mapped, routed.intent.confidence, "fallback_keyword"


_CHANNEL_LABELS = {
    "telefone": "no telefone",
    "whatsapp": "no WhatsApp",
    "web": "no site",
    "app": "no app",
    "loja": "na loja",
}


async def fetch_identity(user_id: str | None) -> dict | None:
    """Query the (mocked) identity API for the customer profile.

    Used to prove the "✓ Verificada" badge comes from a real system call.
    """
    if not user_id:
        return None
    try:
        url = f"{settings.MOCK_IDENTITY_API_URL}/users/{user_id}"
        async with httpx.AsyncClient(timeout=httpx.Timeout(0.05, connect=0.05)) as client:
            res = await client.get(url)
            if res.status_code != 200:
                return None
            return res.json()
    except Exception as exc:
        logger.warning("Identity API unavailable, continuing without profile: %s", exc)
    return None


async def fetch_next_best_action(user_id: str | None) -> dict | None:
    """Query the (mocked) shadow API for the next best action recommendation.

    The NBA is used by the JIT context cards and the copilot to suggest the
    right retention or billing action in the context of the journey.
    """
    if not user_id:
        return None
    try:
        url = f"{settings.MOCK_SUPPORT_API_URL}/next-best-action/{user_id}"
        async with httpx.AsyncClient(timeout=httpx.Timeout(0.05, connect=0.05)) as client:
            res = await client.get(url)
            if res.status_code != 200:
                return None
            data = res.json()
        action = (data or {}).get("recommended_action")
        if not action or not isinstance(action, str) or action == "string":
            logger.warning("NBA API returned placeholder action, ignoring: %r", action)
            return None
        return data
    except Exception as exc:
        logger.warning("NBA API unavailable, continuing without recommendation: %s", exc)
    return None


async def fetch_billing_statement(user_id: str | None) -> dict | None:
    """Query the (mocked) billing API for the open invoice of a customer.

    Real API interaction: GET /billing/statement/{user_id} on the support mock
    (Prism). Falls back to None so chat never breaks when the API is down.
    """
    if not user_id:
        return None
    try:
        url = f"{settings.MOCK_SUPPORT_API_URL}/billing/statement/{user_id}"
        async with httpx.AsyncClient(timeout=httpx.Timeout(0.05, connect=0.05)) as client:
            res = await client.get(url)
            if res.status_code != 200:
                return None
            data = res.json()
        invoice = (data or {}).get("open_invoice") or {}
        value = invoice.get("value")
        barcode = invoice.get("barcode")
        if not isinstance(value, (int, float)) or value <= 0 or value > 100_000:
            logger.warning("Billing API returned implausible value, ignoring: %r", value)
            return None
        if not barcode or not isinstance(barcode, str) or len(barcode) < 20:
            logger.warning("Billing API returned implausible barcode, ignoring: %r", barcode)
            return None
        return data
    except Exception as exc:
        logger.warning("Billing API unavailable, continuing without statement: %s", exc)
    return None


def default_billing_statement(plan: str | None = None) -> dict:
    """Local fallback statement (demo data) when the billing API is unreachable."""
    plan_label = plan or "Claro Fibra 500MB"
    return {
        "user_id": None,
        "open_invoice": {
            "value": 149.90,
            "due_date": "2026-05-25",
            "status": "open",
            "barcode": "34191.00123 45678.901234 56789.012345 1 12345678901234",
        },
    }


def build_billing_client_reply(
    statement: dict | None, context: dict, tenure_part: str
) -> tuple[str, dict]:
    """Client-facing boleto info + billing_context stored for the UI card."""
    invoice = (statement or {}).get("open_invoice") or {}
    value = invoice.get("value")
    due = invoice.get("due_date")
    barcode = invoice.get("barcode")

    if value is not None:
        value_part = f"Encontrei seu boleto em aberto: {_format_brl(float(value))}"
        if due:
            value_part += f" com vencimento em {due[8:10]}/{due[5:7]}"
        value_part += (
            ". Posso te enviar a 2ª via agora ou revisar o valor — o que você prefere?"
        )
    else:
        value_part = "Verifiquei sua fatura e posso te ajudar com a 2ª via ou revisão do valor."

    ctx_billing = {
        "value": value,
        "due_date": due,
        "barcode": barcode or "",
        "status": invoice.get("status"),
    }
    return value_part, ctx_billing


def _format_brl(value: float) -> str:
    return f"R$ {value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _detect_billing_delta(content: str, history: list) -> float | None:
    """Return the invoice delta the customer mentioned (e.g. R$ 30,00 a mais)."""
    texts = [content] + [e.get("content", "") for e in history]

    delta_patterns = [
        r"R\$\s?([0-9]+[.,][0-9]{2})\s+(?:a mais|mais cara|mais caro|acima do combinado)",
        r"([0-9]+[.,][0-9]{2})\s+reais\s+a mais",
        r"veio\s+([0-9]+[.,][0-9]{2})\s+mais cara",
    ]
    for text in texts:
        for pattern in delta_patterns:
            m = re.search(pattern, text, re.IGNORECASE)
            if m:
                return float(m.group(1).replace(",", "."))

    values: set = set()
    for text in texts:
        for fact in extract_facts(text):
            if fact.startswith("valor_fatura:"):
                try:
                    values.add(float(fact.split(":", 1)[1]))
                except ValueError:
                    pass
    if len(values) >= 2:
        lo, hi = min(values), max(values)
        # A small value next to a plausible bill is itself the delta phrase.
        if lo < 60 and hi >= 60:
            return lo
        return hi - lo
    return None


def build_contextual_reply(
    intent: str, context: dict, content: str, history: list, channel: str = "web"
) -> str | None:
    """Memory-aware reply for the main demo intents (pitch §4, "Carlos DEPOIS").

    Proves the platform remembers the customer: mentions plan, tenure and the
    known billing delta, and NEVER re-asks CPF/name/plan/account.
    Returns None to keep the default engine reply.
    """
    if not isinstance(context, dict):
        context = {}
    plan = context.get("plan")
    tenure = context.get("tenure")
    plan_part = f" do seu {plan}" if plan else ""
    tenure_part = f" Você está conosco há {tenure}." if tenure else ""

    if intent == "billing_dispute":
        content_lower = content.lower()
        if any(k in content_lower for k in ["ver se", "corrigida", "corrigiu", "já foi", "ja foi", "status", "andamento", "solução", "solucao", "ajustada"]):
            return (
                f"Carlos, a contestação da sua fatura{plan_part} já está registrada e em análise no setor financeiro. "
                f"Você não precisa repetir nada — o boleto atualizado com o ajuste estará disponível em breve aqui no portal."
            )
        delta = _detect_billing_delta(content, history)
        if delta is not None:
            return (
                f"Entendi, Carlos. A fatura{plan_part} veio {_format_brl(delta)} a mais "
                f"do que o combinado. Vou encaminhar você para quem cuida de fatura — "
                f"sem precisar repetir nada.{tenure_part}"
            )
        return (
            f"Entendi. Recebi sua solicitação sobre a fatura{plan_part}. "
            f"Vou verificar os detalhes e encaminhar ao setor financeiro — "
            f"sem precisar repetir nada.{tenure_part}"
        )
    if intent == "support_technical":
        return (
            f"Entendi. Identifiquei instabilidade no sinal{plan_part}. "
            f"Vou acionar nossa equipe de suporte para o reparo — "
            f"sem precisar repetir nada.{tenure_part}"
        )
    if intent == "cross_channel_handoff":
        lower = content.lower()
        mentioned = None
        if "whatsapp" in lower:
            mentioned = "no WhatsApp"
        elif "telefone" in lower or "liguei" in lower:
            mentioned = "no telefone"
        elif "site" in lower or "web" in lower:
            mentioned = "no site"
        elif "app" in lower:
            mentioned = "no app"
        if not mentioned:
            prev_channels = [
                e.get("channel") for e in history if e.get("channel") and e.get("channel") != channel
            ]
            mentioned = _CHANNEL_LABELS.get(prev_channels[0]) if prev_channels else "em outro canal"
        return (
            f"Vi que você já conversou conosco {mentioned}. Recuperei o que você me contou"
            f"{plan_part} — continuamos de onde paramos, sem você repetir nada.{tenure_part}"
        )
    return None


RETENTION_DISCOUNT_PCT = 15
RETENTION_OLD_VALUE = 149.90
RETENTION_NEW_VALUE = round(RETENTION_OLD_VALUE * (1 - RETENTION_DISCOUNT_PCT / 100), 2)

CANCEL_KEYWORDS = ["cancelar", "cancelamento", "quero sair", "desligar", "encerrar"]
ACCEPT_KEYWORDS = [
    "aceito", "aceitar", "pode aplicar", "quero o desconto", "aplicar o desconto",
    "sim, quero", "sim pode", "quero sim", "fechado", "topo", "aceito a oferta",
]
REFUSE_KEYWORDS = [
    "não quero", "nao quero", "não aceito", "nao aceito", "quero cancelar mesmo",
    "não, cancela", "nao, cancela", "cancela de vez", "quero mesmo cancelar",
]


def handle_retention_flow(
    intent: str, content_lower: str, context: dict
) -> tuple[str | None, dict | None, bool | None, str | None]:
    """Retention offer in context (pitch §4/§8): Clara offers a discount in the
    conversation; the client accepts (journey resolved) or refuses (escalation
    to a retention specialist). Returns (reply_suffix, offer_update,
    handoff_required, handoff_reason).
    """
    ctx = context if isinstance(context, dict) else {}
    offer = ctx.get("retention_offer") or {}
    now_iso = datetime.now(timezone.utc).isoformat()

    # If there's an active offer, handle accept/refuse regardless of intent.
    if offer.get("status") == "offered":
        if any(k in content_lower for k in ACCEPT_KEYWORDS):
            protocol = f"#RET-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
            old_value = offer.get("old_value", RETENTION_OLD_VALUE)
            new_value = offer.get("new_value", RETENTION_NEW_VALUE)
            pct = offer.get("discount_pct", RETENTION_DISCOUNT_PCT)
            suffix = (
                f"Pronto, Carlos! Apliquei o desconto de {pct}% nos próximos 12 meses. "
                f"Sua fatura passa de {_format_brl(float(old_value))} para {_format_brl(float(new_value))}. "
                f"Protocolo {protocol}. Seu plano continua o mesmo, sem nenhuma mudança — "
                f"e você não precisa repetir nada."
            )
            offer_data = {**offer, "status": "accepted", "accepted_at": now_iso, "protocol": protocol}
            return suffix, offer_data, False, None
        if any(k in content_lower for k in REFUSE_KEYWORDS):
            suffix = (
                "Entendi, Carlos. Vou acionar um especialista de retenção para cuidar "
                "disso pessoalmente — sem você repetir nada."
            )
            offer_data = {**offer, "status": "refused", "refused_at": now_iso}
            return (
                suffix,
                offer_data,
                True,
                "Cliente recusou oferta de retenção — deseja cancelar",
            )
        return None, None, None, None

    # No active offer — only offer if the intent is billing and the client
    # mentions cancellation.
    if intent != "billing_dispute":
        return None, None, None, None
    if any(k in content_lower for k in CANCEL_KEYWORDS):
        suffix = (
            f"Antes de qualquer coisa, Carlos: posso aplicar um desconto de "
            f"{RETENTION_DISCOUNT_PCT}% nos próximos 12 meses? Sua fatura cairia de "
            f"{_format_brl(RETENTION_OLD_VALUE)} para {_format_brl(RETENTION_NEW_VALUE)} — "
            f"mesmo plano, sem mudanças. Quer que eu aplique?"
        )
        offer_data = {
            "status": "offered",
            "discount_pct": RETENTION_DISCOUNT_PCT,
            "old_value": RETENTION_OLD_VALUE,
            "new_value": RETENTION_NEW_VALUE,
            "offered_at": now_iso,
        }
        return suffix, offer_data, False, None
    return None, None, None, None

def build_live_demo_reply(content: str, channel: str, context: dict) -> tuple[str, int] | None:
    """Keep the presentation journey deterministic while the live demo is active."""
    if not context.get("demo_mode"):
        return None

    lower = content.lower()
    stage = int(context.get("demo_stage", 0))
    # Never diagnose slowness if the user reported the connection is good/positive
    if any(pos in lower for pos in ["boa", "ótima", "otima", "excelente", "rápida", "rapida", "maravilha", "perfeita"]):
        return None
    if stage == 0 and any(word in lower for word in ["lenta", "lentidão", "lentidao", "slow", "caindo", "queda", "oscilando", "ruim"]):
        return (
            "Entendi, Carlos. Vou analisar a qualidade da sua conexão agora. "
            "A Clara está consultando os dados do seu Claro Fibra 500MB...",
            1,
        )
    if stage == 1:
        return (
            "Analisei sua conexão. Puxamos em nosso sistema que o consumo de upload e download "
            "está muito elevado. Quer entender melhor o que está causando esse consumo?",
            2,
        )
    if stage == 2 and any(word in lower for word in ["arquivo", "vídeo", "video", "edição", "edicao", "trabalho"]):
        return (
            "Agora faz sentido, Carlos. Grandes arquivos de edição de vídeo exigem bastante "
            "upload e download. Para esse perfil, encontrei uma oferta: Claro Fibra 1GB por "
            "R$ 119,90 nos próximos 12 meses, com instalação gratuita. Quer mudar de plano?",
            3,
        )
    if stage == 3 and channel == "whatsapp":
        return (
            "Perfeito. A mudança pode ser concluída com segurança pelo Portal Claro. "
            "Acesse o portal para escolher o novo plano; quando você chegar lá, a Clara "
            "continuará com o mesmo contexto, sem pedir seus dados novamente.",
            4,
        )
    if stage == 4 and channel == "web":
        return (
            "Olá, Carlos! Vi que você concluiu o upgrade para o Claro Fibra 1GB agora há pouco no WhatsApp. "
            "Já configurei seu novo plano aqui no sistema com a condição promocional (R$ 119,90/mês).",
            5,
        )
    if stage in [4, 5] and any(word in lower for word in ["velocidade", "funcionando", "vídeo", "video", "subir", "sim", "perfeito", "termos", "li e aceito", "aceito", "novo plano"]):
        return (
            "Sim! Seu modem já foi atualizado remotamente e o sinal de 1 Giga está 100% liberado. "
            "Como você mencionou no WhatsApp que trabalha com edição de vídeo, otimizei a sua rede para priorizar a estabilidade de upload de grandes arquivos. Posso te ajudar com mais alguma coisa?",
            6,
        )
    if stage == 6 and any(word in lower for word in ["obrigado", "excelente", "era só", "era so", "valeu"]):
        return (
            "Imagina, Carlos! Seus projetos vão subir rapidinho agora. Qualquer coisa, a nossa conversa continua por aqui ou lá no WhatsApp. Bom trabalho!",
            7,
        )
    return None


def build_copilot_suggestions(intent: str, history: list) -> list[str]:
    """Copilot suggestions for the operator, opening with journey continuity (pitch §9)."""
    channels = [e.get("channel") for e in history if e.get("channel")]
    unique_channels = list(dict.fromkeys(channels))
    sources = unique_channels[:-1]
    origin = (
        " e ".join(_CHANNEL_LABELS.get(c, f"no canal {c}") for c in sources)
        if sources
        else None
    )

    if intent == "billing_dispute":
        suggestions = [
            "Olá! Identifiquei a divergência na sua fatura Claro Fibra. Posso aplicar um desconto de retenção de 15% nos próximos 12 meses?",
            "Entendo o problema da cobrança. Já realizei o estorno da diferença de R$ 30,00 e enviei o boleto corrigido de R$ 119,90 no seu e-mail.",
            "Para prosseguirmos com a contestação, poderia confirmar os 3 primeiros dígitos do CPF do titular da conta?",
        ]
    elif intent == "support_technical":
        suggestions = [
            "Olá! Identifiquei instabilidade no sinal da sua região. Gostaria de agendar uma visita técnica sem custos para amanhã?",
            "Realizei uma calibração fina no seu roteador remotamente. Poderia confirmar se os leds voltaram a piscar em verde?",
            "Caso a oscilação de sinal persista, recomendo fazermos a substituição do modem físico por um modelo Dual-Band novo.",
        ]
    else:
        suggestions = [
            "Olá! Sou o atendente humano da Claro e assumi seu atendimento. Como posso lhe ajudar hoje?",
            "Entendi a sua solicitação. Vou verificar os detalhes no sistema e retorno em menos de um minuto.",
            "Para sua segurança, confirma o nome completo do titular cadastrado por favor?",
        ]

    if origin:
        if intent == "billing_dispute":
            opening = f"Carlos, já vi sobre a fatura que você relatou {origin}. Vou corrigir."
        elif intent == "support_technical":
            opening = f"Carlos, já vi sobre o sinal que você relatou {origin}. Vou acionar o reparo."
        else:
            opening = f"Carlos, já vi o que você relatou {origin}. Vamos continuar daqui — sem repetir nada."
        return [opening] + suggestions
    return suggestions


@app.post("/v1/chat/message", response_model=AIResponse)
async def process_message(message: UserMessage, db: AsyncSession = Depends(get_session)):
    session_store = SessionStore(db)

    session_record = await session_store.get_or_create(message.session_id, message.channel)
    ctx_history = (session_record.context or {}).get("history", []) if isinstance(session_record.context, dict) else []
    content_lower = message.content.lower()
    intent, confidence, model = await _resolve_intent(message)

    routed = IntentEngine().route(message)
    routed.intent.intent = intent
    routed.intent.confidence = confidence

    response = IntentEngine().generate_response(routed, model=model)

    ai_reply = None
    if model == "openrouter":
        ai_reply = await OpenRouterClient().generate_reply(
            message.content,
            history=ctx_history,
            context=session_record.context,
            intent=intent,
        )
        if ai_reply:
            response.reply = ai_reply

    if model == "guardrail_rejected":
        response.reply = AIFallbackHandler.resolve_fallback(
            "out_of_scope",
            message.content,
            session_record.context,
            reason="Tentativa de injeção de prompt ou violação de segurança detectada."
        )

    # Memory-aware replies: fallback if real AI is unavailable
    if not ai_reply and model != "guardrail_rejected":
        contextual = build_contextual_reply(
            intent, session_record.context, message.content, ctx_history, message.channel
        )
        if contextual:
            response.reply = contextual

    # Billing: query the (mocked) billing API and bring the boleto to the CLIENT
    # in the chat, not only to the operator panel (JIT context on the client side).
    if intent == "billing_dispute":
        statement = await fetch_billing_statement(
            str(session_record.user_id) if session_record.user_id else None
        )
        if statement is None:
            statement = default_billing_statement()
        client_part, ctx_billing = build_billing_client_reply(
            statement, session_record.context, ""
        )
        response.reply = f"{response.reply} {client_part}".strip()
        session_record.context = dict(session_record.context or {})
        session_record.context["billing_context"] = ctx_billing

    # Retention offer in context (pitch §4/§8): bot offers discount, client
    # accepts (resolved) or refuses (escalation to retention specialist).
    retention_suffix, retention_ctx, retention_handoff, retention_reason = handle_retention_flow(
        intent, content_lower, session_record.context
    )
    if retention_suffix:
        # When the retention flow has a result (accept/refuse/offer), it
        # replaces the entire reply — the generic engine reply is irrelevant.
        response.reply = retention_suffix
    if retention_ctx:
        ctx = dict(session_record.context or {})
        ctx["retention_offer"] = retention_ctx
        session_record.context = ctx
    if retention_handoff is not None:
        response.handoff_required = retention_handoff
        response.handoff_reason = retention_reason
        if retention_handoff is False:
            session_record.handoff_pending = False
            session_record.handoff_reason = None

    # Record real channel shifts in the cross-channel ledger (feeds the TTM
    # reuse index and the journey map): only when the channel actually changed.
    if session_record.user_id and ctx_history:
        last_user_entries = [e for e in ctx_history if e.get("role") == "user"]
        prev_channel = last_user_entries[-1].get("channel") if last_user_entries else session_record.channel
        if prev_channel and prev_channel != message.channel:
            await JourneyStore(db).ingest(
                user_id=session_record.user_id,
                channel=message.channel,
                event="channel_shift",
                last_intent=intent,
                metadata={"previous_channel": prev_channel},
            )

    # Identity check: call the identity mock once per session (proves the
    # "✓ Verificada" badge has a real system behind it).
    ctx = dict(session_record.context or {})
    if session_record.user_id and not ctx.get("identity"):
        identity = await fetch_identity(str(session_record.user_id))
        if identity and identity.get("name"):
            ctx["identity"] = {
                "name": identity["name"],
                "email": identity.get("email"),
                "active": identity.get("active", False),
            }
            logger.info("Identity verified via API: %s", identity["name"])

    # Next Best Action: ask the (mocked) recommendation API what to do next.
    if intent == "billing_dispute" and session_record.user_id and not ctx.get("nba"):
        nba = await fetch_next_best_action(str(session_record.user_id))
        if nba and nba.get("recommended_action"):
            ctx["nba"] = nba
            logger.info("NBA retrieved: %s (%.2f)", nba["recommended_action"], nba.get("confidence", 0))
    if ctx != session_record.context:
        session_record.context = ctx

    if not ai_reply and any(k in content_lower for k in ["meu plano", "qual plano", "consultar plano", "ver meu plano", "saber meu plano", "qual é o meu plano", "meu plano de internet"]):
        plan_name = None
        if session_record.context and isinstance(session_record.context, dict):
            plan_name = session_record.context.get("plan")
        if not plan_name:
            plan_name = "Claro Fibra 500MB"
        response.reply = f"Identifiquei no sistema! O seu plano atual é o {plan_name}. Você pode consultar os detalhes, faturas e benefícios adicionais a qualquer momento diretamente pelo aplicativo Minha Claro."

    if not ai_reply and intent == "plan_change" and not any(
        k in content_lower for k in
        ["meu plano", "qual plano", "consultar plano", "ver meu plano",
         "saber meu plano", "qual é o meu plano", "meu plano de internet"]
    ):
        plan_name = None
        tenure = None
        if session_record.context and isinstance(session_record.context, dict):
            plan_name = session_record.context.get("plan")
            tenure = session_record.context.get("tenure")
        if not plan_name:
            plan_name = "Claro Fibra 500MB"
        tenure_part = f" Você está conosco há {tenure}." if tenure else ""
        response.reply = (
            f"Entendi que você quer mudar de plano! Hoje você está no {plan_name}.{tenure_part} "
            f"Tenho ótimas opções: Claro Fibra 1GB com mais velocidade para jogos e streaming, e condições "
            f"especiais de fidelidade. Quer que eu detalhe as duas para você escolher a melhor?"
        )

    live_demo = build_live_demo_reply(message.content, message.channel, session_record.context or {})
    if live_demo:
        demo_reply, demo_stage = live_demo
        demo_context = dict(session_record.context or {})
        demo_context["demo_stage"] = demo_stage
        session_record.context = demo_context
        if not ai_reply:
            response.reply = demo_reply

    if any(k in content_lower for k in ["li e aceito", "aceito os termos", "aceito o novo plano"]):
        ctx = dict(session_record.context or {})
        ctx["plan"] = "Claro Fibra 1GB"
        ctx["journeyStatus"] = "completed_plan_change"
        ctx["demo_stage"] = 6
        session_record.context = ctx

    entry = {
        "id": f"msg-{message.session_id}-{datetime.now(timezone.utc).timestamp()}",
        "session_id": message.session_id,
        "role": "user",
        "content": message.content,
        "channel": message.channel,
        "intent": intent,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    repetition_detected = False
    previous_user_entries = [e for e in ctx_history if e.get("role") == "user"]
    repeated, reasons = RepetitionEngine.detect_repetition(message.content, previous_user_entries)
    if repeated:
        repetition_detected = True
        if not ai_reply:
            response.reply = (
                "Você já me contou isso antes — eu guardei a sua história aqui. "
                "Não precisa repetir nada! Já registrei os detalhes e a equipe já possui o seu contexto."
            )

    await session_store.append_history(message.session_id, entry)

    # Output Guardrails: Guarantee brand safety, competitor exclusion & content compliance
    validated_reply, is_valid, violation = AIGuardrails.validate_output(response.reply, intent)
    if not is_valid:
        logger.warning("AI Output Guardrail violation (%s). Replacing with resilient ELSE telecom fallback.", violation)
        response.reply = AIFallbackHandler.resolve_fallback(
            intent,
            message.content,
            session_record.context,
            reason=violation
        )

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
    if repetition_detected:
        ctx = dict(session_record.context or {})
        ctx["repetition_count"] = int(ctx.get("repetition_count", 0)) + 1
        ctx["last_repetition"] = {"intent": intent, "reasons": reasons, "content": message.content}
        session_record.context = ctx
    ctx = dict(session_record.context or {})
    known_facts = set(ctx.get("facts", []) or [])
    for e in ctx_history + [entry]:
        known_facts |= extract_facts(e.get("content", ""))
    ctx["facts"] = sorted(known_facts)
    session_record.context = ctx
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


def generate_summary(history: list) -> str:
    if not history:
        return "Sem histórico de mensagens registrado."
    
    messages = [h.get("content", "") for h in history if h.get("role") == "user"]
    last_intent = next((h.get("intent") for h in reversed(history) if h.get("intent")), None)
    last_message = messages[-1].lower() if messages else ""
    
    summary_parts = []
    if last_intent == "billing_dispute" or any(k in last_message for k in ["fatura", "cobrança", "cobranca", "boleto"]):
        summary_parts.append("Cliente com plano Claro Fibra 500MB (há 38 meses). Solicitou cancelamento devido à contestação de valores na fatura atual.")
    elif last_intent == "plan_change" or any(k in last_message for k in ["plano", "mudar de plano", "trocar de plano", "mais velocidade"]):
        summary_parts.append("Cliente quer avaliar troca de plano. Plano atual Claro Fibra 500MB (há 38 meses). Interessado em opções de 1GB com condições de fidelidade.")
    elif last_intent == "support_technical" or any(k in last_message for k in ["sinal", "internet", "lenta", "caindo", "roteador"]):
        summary_parts.append("Cliente relata instabilidade de sinal e lentidão na internet física Claro 500MB. Histórico aponta problemas de conectividade.")
    elif last_intent == "out_of_scope":
        summary_parts.append("Solicitação fora do escopo dos serviços Claro. Atendimento redirecionado para os assuntos de planos, fatura e suporte técnico.")
    else:
        summary_parts.append("Cliente em contato para esclarecer dúvidas de planos de internet.")
        
    if any("cancelar" in m.lower() or "cancelamento" in m.lower() for m in messages):
        summary_parts.append("A escalada foi acionada porque o cliente recusou ofertas padrão de fidelidade e demonstrou insatisfação crítica com o preço.")
    else:
        summary_parts.append("Atendimento em andamento no canal de autoatendimento.")
        
    return " ".join(summary_parts)


@app.get("/v1/session/{session_id}", response_model=SessionDetailResponse)
async def get_session_details(session_id: str, channel: str = None, db: AsyncSession = Depends(get_session)):
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
    result = await db.execute(stmt)
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Session not found")
    
    session_store = SessionStore(db)
    history = await session_store.get_history(session_id)
    ai_summary = generate_summary(history) if record.handoff_pending else None

    active_ticket = None
    if record.handoff_pending:
        active_ticket = {
            "id": f"ticket-{session_id}",
            "subject": record.handoff_reason or "Human operator handoff requested",
            "status": "pending",
            "priority": "high",
            "created_at": record.last_activity,
            "updated_at": record.last_activity
        }
    
    return SessionDetailResponse(
        session_id=record.session_id,
        channel=record.channel,
        active=(record.status == "active"),
        current_intent=record.last_intent,
        handoff_pending=record.handoff_pending,
        context=record.context or {},
        journey_start=record.started_at,
        last_activity=record.last_activity,
        active_ticket=active_ticket,
        ai_summary=ai_summary
    )


@app.post("/v1/chat/reset-signal")
async def reset_signal(payload: dict, db: AsyncSession = Depends(get_session)):
    session_id = payload.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id is required")
        
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
    result = await db.execute(stmt)
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Session not found")
        
    import httpx
    mock_payload = {
        "user_id": str(record.user_id) if record.user_id else str(uuid.uuid4()),
        "channel": record.channel,
        "event": "reset_signal",
        "metadata": {"protocol": "#CLR-2026-0519"}
    }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post("http://mock-support-api:4010/ingest", json=mock_payload)
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning("Failed to contact mock-support-api: %s", e)
        
    session_store = SessionStore(db)
    entry = {
        "id": f"msg-{session_id}-reset-{datetime.now(timezone.utc).timestamp()}",
        "session_id": session_id,
        "role": "assistant",
        "content": "Reset realizado com sucesso. Protocolo #CLR-2026-0519 aberto automaticamente. O roteador vai reiniciar nos próximos 30 segundos — a conexão pode ficar instável por até 2 minutos.",
        "channel": record.channel,
        "intent": "support_technical",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await session_store.append_history(session_id, entry)
    
    return {
        "success": True,
        "protocol": "#CLR-2026-0519",
        "message": "Reset realizado com sucesso. Protocolo #CLR-2026-0519 aberto automaticamente."
    }


@app.get("/api/v1/admin/handoff-queue")
async def get_handoff_queue(db: AsyncSession = Depends(get_session)):
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry).where(SessionRegistry.handoff_pending == True)
    result = await db.execute(stmt)
    records = result.scalars().all()
    queue = [{
        "session_id": r.session_id,
        "channel": r.channel,
        "current_intent": r.last_intent,
        "handoff_pending": r.handoff_pending,
        "handoff_reason": r.handoff_reason,
        "last_activity": r.last_activity.isoformat() if r.last_activity else None
    } for r in records]
    return {"queue": queue, "total": len(queue)}


@app.post("/api/v1/admin/handoff/{sessionId}/resolve")
async def resolve_handoff(sessionId: str, db: AsyncSession = Depends(get_session)):
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry).where(SessionRegistry.session_id == sessionId)
    result = await db.execute(stmt)
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Session not found")
    record.handoff_pending = False
    record.handoff_reason = None
    await db.commit()
    return {"session_id": sessionId, "status": "resolved"}


@app.get("/api/v1/admin/sessions")
async def get_sessions(active_only: bool = False, db: AsyncSession = Depends(get_session)):
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry)
    if active_only:
        stmt = stmt.where(SessionRegistry.status == "active")
    result = await db.execute(stmt)
    records = result.scalars().all()
    sessions = [{
        "session_id": r.session_id,
        "channel": r.channel,
        "status": r.status,
        "current_intent": r.last_intent,
        "handoff_pending": r.handoff_pending,
        "last_activity": r.last_activity.isoformat() if r.last_activity else None
    } for r in records]
    return {"sessions": sessions, "total": len(sessions)}


@app.get("/v1/copilot/suggestions/{session_id}")
async def get_copilot_suggestions(session_id: str, db: AsyncSession = Depends(get_session)):
    session_store = SessionStore(db)
    status = await session_store.get_status(session_id)
    if not status:
        raise HTTPException(status_code=404, detail="Session not found")

    intent = status.current_intent
    history = await session_store.get_history(session_id)

    return {"suggestions": build_copilot_suggestions(intent or "general_inquiry", history)}


@app.post("/v1/chat/agent-message")
async def send_agent_message(payload: dict, db: AsyncSession = Depends(get_session)):
    session_id = payload.get("session_id")
    content = payload.get("content")
    if not session_id or not content:
        raise HTTPException(status_code=400, detail="session_id and content are required")
        
    from src.oneclaro.models import SessionRegistry
    from sqlalchemy import select
    stmt = select(SessionRegistry).where(SessionRegistry.session_id == session_id)
    result = await db.execute(stmt)
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Session not found")
        
    session_store = SessionStore(db)
    entry = {
        "id": f"msg-agent-{session_id}-{datetime.now(timezone.utc).timestamp()}",
        "session_id": session_id,
        "role": "assistant",
        "content": content,
        "channel": record.channel,
        "intent": record.last_intent or "general_inquiry",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await session_store.append_history(session_id, entry)
    
    return {"success": True, "entry": entry}


@app.post("/v1/admin/reset-demo")
async def reset_demo(db: AsyncSession = Depends(get_session)):
    import json
    import uuid
    from datetime import datetime, timezone
    from sqlalchemy import text
    from src.oneclaro.cache import get_cache
    
    session_ids = ['session-default', 'session-support', 'session-billing', 'session-handoff', 'session-general', 'session-whatsapp', 'session-live']
    for sid in session_ids:
        await db.execute(text("DELETE FROM cross_channel_ledger WHERE session_id = :sid"), {"sid": sid})
        await db.execute(text("DELETE FROM session_registry WHERE session_id = :sid"), {"sid": sid})
    await db.commit()
    
    user_id = uuid.UUID("793f3803-0aab-45c8-b0ac-586d088866f4")
    await db.execute(text("DELETE FROM customer_profiles WHERE id = :id"), {"id": str(user_id)})
    await db.commit()
    await db.execute(
        text(
            """
            INSERT INTO customer_profiles (id, full_name, email, phone, document_id, active_contract_status, tenure_months, preferences, metadata, created_at, updated_at)
            VALUES (:id, 'Carlos Mendes', 'carlos.mendes@example.com', '11999999999', '12345678901', 'active', 38, '{}', '{}', :now, :now)
            """
        ),
        {"id": str(user_id), "now": datetime.now(timezone.utc)}
    )
    
    now = datetime.now(timezone.utc)
    
    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, started_at, last_activity)
            VALUES (:id, 'session-default', :uid, 'web', 'active', :context, 'general_inquiry', false, :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-default-1",
                        "session_id": "session-default",
                        "role": "user",
                        "content": "Olá, gostaria de saber quais são os planos disponíveis.",
                        "channel": "web",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-default-2",
                        "session_id": "session-default",
                        "role": "assistant",
                        "content": "Olá! Temos planos de Claro Fibra 500MB e 1GB com condições especiais de fidelidade. Posso ajudar a escolher?",
                        "channel": "web",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )
    
    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
            VALUES (:id, 'session-support', :uid, 'web', 'active', :context, 'support_technical', true, 'Instabilidade recorrente do sinal de internet física Claro 500MB', :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-support-1",
                        "session_id": "session-support",
                        "role": "user",
                        "content": "minha internet está caindo toda hora",
                        "channel": "web",
                        "intent": "support_technical",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-support-2",
                        "session_id": "session-support",
                        "role": "assistant",
                        "content": "Entendo a frustração. Identifiquei instabilidade no sinal do seu roteador principal Claro Fibra 500MB. Você gostaria de tentar reiniciar o sinal remotamente?",
                        "channel": "web",
                        "intent": "support_technical",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )
    
    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
            VALUES (:id, 'session-billing', :uid, 'web', 'active', :context, 'billing_dispute', true, 'Contestação do valor da fatura atual (R$ 149,90 vs R$ 119,90 prometido)', :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-billing-1",
                        "session_id": "session-billing",
                        "role": "user",
                        "content": "Minha fatura veio muito alta. O valor cobrado é de R$ 149,90 mas eu contratei por R$ 119,90.",
                        "channel": "web",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-billing-2",
                        "session_id": "session-billing",
                        "role": "assistant",
                        "content": "Peço desculpas pelo transtorno. Estou verificando sua fatura de Claro Fibra 500MB (vencimento 25/05) no valor de R$ 149,90. Para prosseguirmos com a contestação fina, vou transferir para um operador humano analisar a promoção ativa.",
                        "channel": "web",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )

    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
            VALUES (:id, 'session-handoff', :uid, 'whatsapp', 'active', :context, 'billing_dispute', true, 'Troca de canal detectada. Handoff pendente do WhatsApp.', :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-handoff-phone",
                        "session_id": "session-handoff",
                        "role": "user",
                        "content": "Liguei porque minha fatura veio R$ 30,00 mais cara do que o combinado.",
                        "channel": "telefone",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-handoff-phone-2",
                        "session_id": "session-handoff",
                        "role": "assistant",
                        "content": "Entendi, Carlos. Sua fatura do Claro Fibra 500MB veio R$ 149,90 em vez de R$ 119,90. Vou te transferir para o WhatsApp para continuarmos com mais detalhes.",
                        "channel": "telefone",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-handoff-1",
                        "session_id": "session-handoff",
                        "role": "user",
                        "content": "Quero cancelar minha assinatura, fatura de R$ 149,90 veio errada no whatsapp",
                        "channel": "whatsapp",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-handoff-2",
                        "session_id": "session-handoff",
                        "role": "assistant",
                        "content": "Sinto muito que você esteja considerando o cancelamento. Notei que você iniciou o contato no WhatsApp contestando sua fatura de R$ 149,90. Um atendente especializado em retenção vai assumir.",
                        "channel": "whatsapp",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-handoff-web",
                        "session_id": "session-handoff",
                        "role": "user",
                        "content": "Acessei o site para ver se a fatura já foi corrigida. Ainda consta R$ 149,90.",
                        "channel": "web",
                        "intent": "billing_dispute",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )
    
    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, started_at, last_activity)
            VALUES (:id, 'session-general', :uid, 'web', 'active', :context, 'general_inquiry', false, :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-general-1",
                        "session_id": "session-general",
                        "role": "user",
                        "content": "Boa tarde! Quero saber como funciona a instalação do Claro Fibra.",
                        "channel": "web",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-general-2",
                        "session_id": "session-general",
                        "role": "assistant",
                        "content": "Boa tarde! A instalação é gratuita e agendada em até 48 horas. Posso verificar a disponibilidade na sua região.",
                        "channel": "web",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )

    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, started_at, last_activity)
            VALUES (:id, 'session-whatsapp', :uid, 'whatsapp', 'active', :context, 'general_inquiry', false, :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "history": [
                    {
                        "id": "msg-whatsapp-1",
                        "session_id": "session-whatsapp",
                        "role": "user",
                        "content": "Oi, gostaria de saber o que inclui o plano Claro Fibra 500MB.",
                        "channel": "whatsapp",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    },
                    {
                        "id": "msg-whatsapp-2",
                        "session_id": "session-whatsapp",
                        "role": "assistant",
                        "content": "Olá! O Claro Fibra 500MB inclui internet de altíssima velocidade, Wi-Fi 6 e instalação gratuita. Posso te mostrar mais detalhes?",
                        "channel": "whatsapp",
                        "intent": "general_inquiry",
                        "created_at": now.isoformat()
                    }
                ]
            }),
            "now": now
        }
    )
    
    await db.execute(
        text(
            """
            INSERT INTO session_registry (id, session_id, user_id, channel, status, context, last_intent, handoff_pending, started_at, last_activity)
            VALUES (:id, 'session-live', :uid, 'web', 'active', :context, NULL, false, :now, :now)
            """
        ),
        {
            "id": str(uuid.uuid4()),
            "uid": str(user_id),
            "context": json.dumps({
                "plan": "Claro Fibra 500MB",
                "tenure": "38 meses",
                "demo_mode": True,
                "demo_stage": 0,
                "history": []
            }),
            "now": now
        }
    )

    await db.commit()

    cache = get_cache()
    for sid in session_ids:
        await cache.delete(sid)

    return {"success": True, "message": "Database successfully re-seeded for demo state"}