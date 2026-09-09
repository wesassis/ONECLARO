"""Unit tests for pitch-driven continuity behaviors (PITCH_NARRATIVO.txt).

Covers the "Carlos DEPOIS" journey:
- memory-aware replies that never re-ask known information (pitch §4)
- copilot suggestions that open with journey continuity (pitch §9)
"""
from src.main import build_contextual_reply, build_copilot_suggestions

CARLOS_CONTEXT = {"plan": "Claro Fibra 500MB", "tenure": "38 meses"}

HISTORY_THREE_CHANNELS = [
    {
        "id": "m1",
        "role": "user",
        "content": "Liguei porque minha fatura veio R$ 30,00 mais cara do que o combinado.",
        "channel": "telefone",
        "intent": "billing_dispute",
    },
    {
        "id": "m2",
        "role": "user",
        "content": "Quero cancelar minha assinatura, fatura de R$ 149,90 veio errada no whatsapp",
        "channel": "whatsapp",
        "intent": "billing_dispute",
    },
    {
        "id": "m3",
        "role": "user",
        "content": "Acessei o site para ver se a fatura já foi corrigida. Ainda consta R$ 149,90.",
        "channel": "web",
        "intent": "billing_dispute",
    },
]


class TestBillingReplyMemoryAware:
    def test_billing_reply_mentions_plan_and_delta(self):
        reply = build_contextual_reply(
            "billing_dispute", CARLOS_CONTEXT, "minha fatura veio errada", HISTORY_THREE_CHANNELS
        )
        assert reply is not None
        assert "Claro Fibra 500MB" in reply
        assert "30,00" in reply
        assert "sem precisar repetir nada" in reply
        assert "38 meses" in reply

    def test_billing_reply_never_reasks(self):
        reply = build_contextual_reply(
            "billing_dispute", CARLOS_CONTEXT, "minha fatura veio errada", HISTORY_THREE_CHANNELS
        )
        lower = reply.lower()
        assert "cpf" not in lower
        assert "nome" not in lower
        assert "número da conta" not in lower
        assert "qual o seu" not in lower

    def test_billing_reply_without_delta_is_still_memory_aware(self):
        reply = build_contextual_reply(
            "billing_dispute", CARLOS_CONTEXT, "minha fatura veio errada", []
        )
        assert reply is not None
        assert "Claro Fibra 500MB" in reply
        assert "sem precisar repetir nada" in reply


class TestSupportReplyMemoryAware:
    def test_support_reply_mentions_plan(self):
        reply = build_contextual_reply(
            "support_technical", CARLOS_CONTEXT, "minha internet caiu", []
        )
        assert reply is not None
        assert "Claro Fibra 500MB" in reply
        assert "sem precisar repetir nada" in reply


class TestCrossChannelReply:
    def test_cross_channel_reply_mentions_previous_channel(self):
        reply = build_contextual_reply(
            "cross_channel_handoff",
            CARLOS_CONTEXT,
            "falei no whatsapp antes",
            HISTORY_THREE_CHANNELS,
            channel="web",
        )
        assert reply is not None
        assert "no WhatsApp" in reply
        assert "sem você repetir nada" in reply

    def test_cross_channel_reply_falls_back_to_history_channel(self):
        reply = build_contextual_reply(
            "cross_channel_handoff",
            CARLOS_CONTEXT,
            "continuo a conversa",
            HISTORY_THREE_CHANNELS,
            channel="web",
        )
        assert reply is not None
        assert "no telefone" in reply


class TestCopilotContinuity:
    def test_copilot_opens_with_continuity_for_cross_channel_journey(self):
        suggestions = build_copilot_suggestions("billing_dispute", HISTORY_THREE_CHANNELS)
        assert suggestions[0].startswith("Carlos, já vi sobre a fatura")
        assert "no telefone" in suggestions[0]
        assert "no WhatsApp" in suggestions[0]

    def test_copilot_keeps_standard_suggestions_after_opening(self):
        suggestions = build_copilot_suggestions("billing_dispute", HISTORY_THREE_CHANNELS)
        assert len(suggestions) == 4
        assert any("Olá!" in s for s in suggestions)
        assert any("retenção" in s or "desconto" in s for s in suggestions)

    def test_copilot_without_cross_channel_has_no_opening(self):
        single_channel = HISTORY_THREE_CHANNELS[:1]
        suggestions = build_copilot_suggestions("billing_dispute", single_channel)
        assert len(suggestions) == 3
        assert not suggestions[0].startswith("Carlos, já vi")