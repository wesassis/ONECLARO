import pytest
import uuid
import os
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool
from sqlalchemy import text
from src.main import app

DEFAULT_DATABASE_URL = (
    "postgresql+asyncpg://oneclaro:oneclaro_dev@localhost:5432/oneclaro"
)
DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)

@pytest.mark.integration
@pytest.mark.anyio
async def test_copilot_suggestions_and_agent_message():
    """
    Test copilot suggestions retrieval and agent message insertion.
    """
    user_id = uuid.uuid4()
    session_id = f"test-copilot-{uuid.uuid4()}"
    engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
    
    # 1. Create a customer profile and session in the database
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO customer_profiles (id, full_name, email, phone, document_id, active_contract_status, tenure_months)
                VALUES (:id, 'Maria Clara', 'maria.clara@example.com', '11999999999', '12345678901', 'active', 38)
                """
            ),
            {"id": user_id}
        )
    
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 2. Ingest session to initialize database entry
            ingest_payload = {
                "session_id": session_id,
                "channel": "web",
                "user_id": str(user_id),
                "context": {"plan": "Claro Fibra 500MB", "tenure": "38 meses"}
            }
            ingest_res = await client.post("/ingest", json=ingest_payload)
            assert ingest_res.status_code == 201

            # 3. Test GET copilot suggestions
            response = await client.get(f"/v1/copilot/suggestions/{session_id}")
            assert response.status_code == 200
            body = response.json()
            assert "suggestions" in body
            assert len(body["suggestions"]) >= 2
            assert any("Olá!" in s for s in body["suggestions"])

            # 4. Test POST agent-message
            agent_payload = {
                "session_id": session_id,
                "content": "Olá, sou o atendente humano da Claro. Como posso ajudar?"
            }
            agent_res = await client.post("/v1/chat/agent-message", json=agent_payload)
            assert agent_res.status_code == 200
            agent_body = agent_res.json()
            assert agent_body["success"] is True
            assert agent_body["entry"]["role"] == "assistant"
            assert agent_body["entry"]["content"] == agent_payload["content"]

            # 5. Fetch history to verify it is logged
            history_payload = {"session_id": session_id}
            hist_response = await client.post("/v1/chat/history", json=history_payload)
            assert hist_response.status_code == 200
            hist_body = hist_response.json()
            
            entries = hist_body["entries"]
            assert len(entries) >= 1
            assert entries[-1]["role"] == "assistant"
            assert entries[-1]["content"] == agent_payload["content"]
            
    finally:
        # 6. Clean up database records
        async with engine.begin() as conn:
            await conn.execute(
                text("DELETE FROM cross_channel_ledger WHERE user_id = :id"),
                {"id": user_id}
            )
            await conn.execute(
                text("DELETE FROM session_registry WHERE session_id = :session_id"),
                {"session_id": session_id}
            )
            await conn.execute(
                text("DELETE FROM customer_profiles WHERE id = :id"),
                {"id": user_id}
            )
        await engine.dispose()
