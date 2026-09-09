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
async def test_admin_reset_demo_endpoint():
    """
    POST /v1/admin/reset-demo must clear old records and seed standard demo sessions.
    """
    transport = ASGITransport(app=app)
    
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Trigger reset-demo endpoint
        response = await client.post("/v1/admin/reset-demo")
        assert response.status_code == 200
        body = response.json()
        assert body["success"] is True
        assert "seeded" in body["message"]

        # Validate that the database contains the default customer and demo sessions
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            # Check customer profile exists
            profile_res = await conn.execute(
                text("SELECT full_name FROM customer_profiles WHERE id = :uid"),
                {"uid": uuid.UUID("793f3803-0aab-45c8-b0ac-586d088866f4")}
            )
            row = profile_res.scalar()
            assert row == "Carlos Mendes"

            # Check demo sessions exist in session registry
            sessions_res = await conn.execute(
                text("SELECT session_id FROM session_registry WHERE session_id IN ('session-default', 'session-support', 'session-billing', 'session-handoff')")
            )
            seeded_ids = {r[0] for r in sessions_res.fetchall()}
            assert seeded_ids == {'session-default', 'session-support', 'session-billing', 'session-handoff'}

        await engine.dispose()
