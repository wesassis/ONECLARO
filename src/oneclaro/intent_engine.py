import logging
from src.oneclaro.schemas import UserMessage, IntentPayload, RoutingIntent, AIResponse

logger = logging.getLogger(__name__)

INTENT_MAP: dict[str, list[str]] = {
    "greeting": ["olá", "oi", "bom dia", "boa tarde", "hello", "hey"],
    "farewell": ["tchau", "até logo", "adeus", "bye", "obrigado"],
    "support": ["ajuda", "suporte", "problema", "erro", "help", "bug", "caiu", "caindo", "sem sinal", "lenta", "lento", "lentidão", "lentidao", "queda", "instável", "instavel", "não funciona", "nao funciona", "sem internet", "sem rede"],
    "status": ["status", "andamento", "onde está", "progresso"],
    "billing": ["fatura", "pagamento", "boleto", "cobrança", "preço"],
    "info": ["informação", "como funciona", "o que é", "detalhes"],
    "plan_change": [
        "mudar de plano",
        "trocar de plano",
        "quero outro plano",
        "novo plano",
        "melhor plano",
        "recomenda um plano",
        "recomende um plano",
        "qual você me recomenda",
        "qual voce me recomenda",
        "quais são os planos",
        "quais sao os planos",
        "opções de plano",
        "opcoes de plano",
        "mais velocidade",
    ],
    "out_of_scope": [
        "dor de barriga",
        "dor de cabeça",
        "receita de",
        "curso de",
        "contabilidade",
        "medicamento",
        "doença",
        "doenca",
        "comida",
        "receita",
        "viagem",
        "imposto de renda",
        "consulta médica",
        "consulta medica",
        "médico",
        "medico",
        "advogado",
        "psicólogo",
        "psicologo",
    ],
    "cross_channel": [
        "falei no whatsapp",
        "falei pelo whatsapp",
        "falei no telefone",
        "falei pelo telefone",
        "conversei no whatsapp",
        "conversei pelo whatsapp",
        "conversei no telefone",
        "conversei pelo telefone",
        "mandei mensagem no whatsapp",
        "mandei mensagem pelo whatsapp",
        "liguei antes",
        "liguei para",
        "liguei pra",
        "liguei na claro",
        "liguei no 106",
    ],
}

PCEU_INTENT_MAP: dict[str, str] = {
    "support": "support_technical",
    "billing": "billing_dispute",
    "info": "general_inquiry",
    "plan_change": "plan_change",
    "out_of_scope": "out_of_scope",
    "cross_channel": "cross_channel_handoff",
}

REPLY_MAP: dict[str, str] = {
    "support_technical": "Identifiquei um problema técnico. Vou acionar nossa equipe de suporte para ajudar com o reparo.",
    "billing_dispute": "Recebi sua solicitação sobre faturamento. Vou verificar os detalhes e encaminhar ao setor financeiro.",
    "cross_channel_handoff": "Vi que você já conversou conosco em outro canal. Deixe-me recuperar seu histórico para dar continuidade.",
    "general_inquiry": "Com certeza! Vou buscar essa informação para você e já retorno.",
    "plan_change": "Posso te ajudar a encontrar o plano ideal! Deixa eu ver as opções disponíveis para o seu perfil.",
    "out_of_scope": "Isso foge do que eu cuido por aqui, mas posso te ajudar com planos, fatura ou suporte técnico da Claro. Quer seguir por um desses?",
    "greeting": "Olá! Como posso ajudar você hoje?",
    "farewell": "Obrigado pelo contato. Até logo!",
    "support": "Vou transferir seu caso para nossa equipe de suporte.",
    "status": "Deixe-me verificar o andamento do seu processo.",
    "billing": "Vou encaminhar sua solicitação para o setor financeiro.",
    "info": "Claro! Vou buscar as informações para você.",
    "unknown": "Não entendi completamente. Pode reformular?",
}

PCEU_INTENTS = {"support_technical", "billing_dispute", "cross_channel_handoff", "general_inquiry", "plan_change", "out_of_scope"}
HANDOFF_INTENTS = {"support", "support_technical"}


class IntentEngine:
    def __init__(self):
        self._intent_map = INTENT_MAP

    def classify(self, message: UserMessage) -> IntentPayload:
        content_lower = message.content.lower()
        best_intent = "unknown"
        best_confidence = 0.0

        for intent, keywords in self._intent_map.items():
            for kw in keywords:
                if kw in content_lower:
                    confidence = len(kw) / max(len(content_lower), 1)
                    if confidence > best_confidence:
                        best_confidence = min(confidence * 2, 0.95)
                        best_intent = intent

        return IntentPayload(
            intent=best_intent,
            confidence=best_confidence if best_confidence > 0 else 0.1,
            entities=self._extract_entities(content_lower),
        )

    def _extract_entities(self, content: str) -> dict:
        entities = {}
        words = content.split()
        for i, w in enumerate(words):
            if w.isdigit() and len(w) <= 6:
                entities.setdefault("numbers", []).append(int(w))
        return entities

    def route(self, message: UserMessage) -> RoutingIntent:
        intent = self.classify(message)
        return RoutingIntent(
            session_id=message.session_id,
            channel=message.channel,
            original_content=message.content,
            intent=intent,
            context={"previous_intents": []},
        )

    def generate_response(self, routed: RoutingIntent, model: str = "keyword") -> AIResponse:
        intent_name = routed.intent.intent
        handoff_required = intent_name in HANDOFF_INTENTS and routed.intent.confidence > 0.6

        reply = REPLY_MAP.get(intent_name, REPLY_MAP["unknown"])

        return AIResponse(
            session_id=routed.session_id,
            reply=reply,
            confidence=routed.intent.confidence,
            intent_used=intent_name,
            context_updated={"last_intent": intent_name, "channel": routed.channel, "model": model},
            handoff_required=handoff_required,
            handoff_reason="Suporte humano necessário" if handoff_required else None,
        )
