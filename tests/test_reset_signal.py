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
async def test_reset_signal_endpoint():
    """
    POST /v1/chat/reset-signal must return success and the specific protocol.
    It should also append the message to session chat history.
    """
    user_id = uuid.uuid4()
    session_id = f"test-session-{uuid.uuid4()}"
    engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
    
    # 1. Create a customer profile in the database to satisfy the foreign key constraint
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO customer_profiles (id, full_name, email, phone, document_id, active_contract_status, tenure_months)
                VALUES (:id, 'Test User', 'test@example.com', '123456', '123456789', 'active', 38)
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

            # 3. Post reset-signal
            reset_payload = {"session_id": session_id}
            response = await client.post("/v1/chat/reset-signal", json=reset_payload)
            
            assert response.status_code == 200
            body = response.json()
            assert body["success"] is True
            assert body["protocol"] == "#CLR-2026-0519"
            assert "Reset realizado com sucesso" in body["message"]

            # 4. Fetch history to verify the reset confirmation message is logged
            history_payload = {"session_id": session_id}
            hist_response = await client.post("/v1/chat/history", json=history_payload)
            assert hist_response.status_code == 200
            hist_body = hist_response.json()
            
            entries = hist_body["entries"]
            assert len(entries) >= 1
            reset_entry = entries[-1]
            assert reset_entry["role"] == "assistant"
            assert "Reset realizado com sucesso" in reset_entry["content"]
            assert "#CLR-2026-0519" in reset_entry["content"]
            
    finally:
        # 5. Clean up database records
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
