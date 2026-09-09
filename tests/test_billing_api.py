"""Unit tests for the billing API integration (mocked interaction with value).

Covers: fetching the open invoice from the (mocked) billing API, the
client-facing reply carrying the boleto info, the fallback when the API is
unreachable, and the billing_context stored for the UI card.
"""
import pytest

from src.main import (
    build_billing_client_reply,
    default_billing_statement,
    fetch_billing_statement,
)

STATEMENT = {
    "user_id": "793f3803-0aab-45c8-b0ac-586d088866f4",
    "open_invoice": {
        "value": 149.90,
        "due_date": "2026-05-25",
        "status": "open",
        "barcode": "34191.00123 45678.901234 56789.012345 1 12345678901234",
    },
}


class TestFetchBillingStatement:
    @pytest.mark.anyio
    async def test_fetch_returns_none_when_no_user(self):
        assert await fetch_billing_statement(None) is None

    @pytest.mark.anyio
    async def test_fetch_returns_none_when_api_down(self, monkeypatch):
        async def boom(*args, **kwargs):
            raise ConnectionError("mock down")

        monkeypatch.setattr("src.main.httpx.AsyncClient.get", boom)
        assert await fetch_billing_statement("793f3803-0aab-45c8-b0ac-586d088866f4") is None


class TestDefaultStatement:
    def test_default_statement_has_boleto_data(self):
        stmt = default_billing_statement()
        assert stmt["open_invoice"]["value"] == 149.90
        assert "barcode" in stmt["open_invoice"]
        assert "34191" in stmt["open_invoice"]["barcode"]


class TestBuildBillingClientReply:
    def test_reply_mentions_value_and_due_date(self):
        reply, ctx = build_billing_client_reply(STATEMENT, {}, "")
        assert "149,90" in reply
        assert "25/05" in reply
        assert "2ª via" in reply

    def test_context_stores_boleto_for_ui_card(self):
        _, ctx = build_billing_client_reply(STATEMENT, {}, "")
        assert ctx["value"] == 149.90
        assert ctx["due_date"] == "2026-05-25"
        assert "34191" in ctx["barcode"]
        assert ctx["status"] == "open"

    def test_reply_without_statement_still_offers_help(self):
        reply, ctx = build_billing_client_reply(None, {}, "")
        assert "2ª via" in reply
        assert ctx["value"] is None

    def test_brl_formatting(self):
        reply, _ = build_billing_client_reply(STATEMENT, {}, "")
        assert "R$ 149,90" in reply