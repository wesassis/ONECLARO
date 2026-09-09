"""Unit tests for the context-aware retention flow (pitch §4/§6/§8).

Covers: the offer triggered by cancellation, acceptance resolving the journey,
and refusal escalating to a retention specialist (handoff).
"""
from src.main import (
    handle_retention_flow,
    RETENTION_DISCOUNT_PCT,
    RETENTION_OLD_VALUE,
    RETENTION_NEW_VALUE,
)


class TestOffer:
    def test_cancel_triggers_offer(self):
        suffix, offer, handoff, reason = handle_retention_flow(
            "billing_dispute", "quero cancelar minha assinatura, fatura veio errada", {}
        )
        assert suffix is not None
        assert f"{RETENTION_DISCOUNT_PCT}%" in suffix
        assert "127,42" in suffix
        assert offer["status"] == "offered"
        assert offer["new_value"] == RETENTION_NEW_VALUE
        assert handoff is False  # override engine handoff — offer keeps the convo open

    def test_cancelamento_word_also_triggers(self):
        result, offer, _, _ = handle_retention_flow(
            "billing_dispute", "vou cancelar meu plano", {}
        )
        assert result is not None
        assert offer["status"] == "offered"

    def test_non_billing_intent_is_ignored(self):
        result, offer, handoff, _ = handle_retention_flow(
            "support_technical", "quero cancelar", {}
        )
        assert result is None
        assert offer is None
        assert handoff is None

    def test_no_offer_without_cancel_keyword(self):
        result, offer, _, _ = handle_retention_flow(
            "billing_dispute", "minha fatura veio mais cara", {}
        )
        assert result is None
        assert offer is None


class TestAccept:
    def test_accept_resolves_without_handoff(self):
        offer = {"status": "offered", "old_value": RETENTION_OLD_VALUE, "new_value": RETENTION_NEW_VALUE}
        ctx = {"retention_offer": offer}
        result, updated, handoff, reason = handle_retention_flow(
            "billing_dispute", "aceito a oferta", ctx
        )
        assert result is not None
        assert "Protocolo" in result
        assert updated["status"] == "accepted"
        assert updated["protocol"].startswith("#RET-")
        assert handoff is False
        assert reason is None

    def test_accept_synonym(self):
        ctx = {"retention_offer": {"status": "offered"}}
        _, updated, handoff, _ = handle_retention_flow(
            "billing_dispute", "pode aplicar o desconto", ctx
        )
        assert updated["status"] == "accepted"
        assert handoff is False


class TestRefuse:
    def test_refuse_escalates_to_human(self):
        ctx = {"retention_offer": {"status": "offered"}}
        result, updated, handoff, reason = handle_retention_flow(
            "billing_dispute", "não quero, quero cancelar mesmo", ctx
        )
        assert result is not None
        assert "especialista de retenção" in result
        assert updated["status"] == "refused"
        assert handoff is True
        assert "retenção" in reason

    def test_no_response_after_offer_is_noop(self):
        ctx = {"retention_offer": {"status": "offered"}}
        result, updated, handoff, _ = handle_retention_flow(
            "billing_dispute", "minha internet está lenta demais", ctx
        )
        assert result is None
        assert updated is None
        assert handoff is None