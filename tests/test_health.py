"""
Test-first (Red→Green) for GET /health endpoint.
ATRA-37: FastAPI Boilerplate + TDD
"""
import pytest
from httpx import ASGITransport, AsyncClient


@pytest.mark.anyio
async def test_health_endpoint_returns_200_and_expected_payload():
    """
    GET /health MUST return HTTP 200 with JSON:
    {
      "status": "ok",
      "service": "oneclaro-shadow-layer"
    }
    """
    from src.main import app

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "oneclaro-shadow-layer"
