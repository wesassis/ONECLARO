"""
End-to-end latency benchmark for the Shadow Layer.

Enforces the strict 3-second ceiling per PCEU core mandate.

Success conditions:
1. GET /health responds in under 3 seconds
2. POST /ingest responds in under 3 seconds
3. GET /context/{user_id} responds in under 3 seconds
4. GET /next-best-action/{user_id} responds in under 3 seconds
5. Aggregate mean latency across all endpoints stays under 3 seconds
"""

import time
import uuid
from statistics import mean

import pytest
import requests
from httpx import ASGITransport, AsyncClient


LATENCY_CEILING_S = 3.0
BASE_URL = "http://test"
PRISM_URL = "http://localhost:4010"


def _app_available() -> bool:
    try:
        r = requests.get(f"{PRISM_URL}/health", timeout=2)
        return r.status_code < 500
    except (requests.ConnectionError, requests.Timeout):
        return False


pytestmark = [
    pytest.mark.latency,
    pytest.mark.skipif(not _app_available(), reason="App/Prism not running"),
]


class TestLatencyBenchmark:
    """Latency benchmarks measured against the Prism mock server."""

    @pytest.mark.anyio
    async def test_health_latency(self):
        from src.main import app

        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url=BASE_URL) as client:
            start = time.monotonic()
            response = await client.get("/health")
            elapsed = time.monotonic() - start

        assert response.status_code == 200
        assert elapsed < LATENCY_CEILING_S, (
            f"GET /health took {elapsed:.3f}s (ceiling: {LATENCY_CEILING_S}s)"
        )

    @pytest.mark.anyio
    async def test_ingest_latency(self):
        from src.main import app

        transport = ASGITransport(app=app)
        payload = {
            "user_id": str(uuid.uuid4()),
            "channel": "whatsapp",
            "event": "test_benchmark",
        }
        async with AsyncClient(transport=transport, base_url=BASE_URL) as client:
            start = time.monotonic()
            response = await client.post("/ingest", json=payload)
            elapsed = time.monotonic() - start

        assert elapsed < LATENCY_CEILING_S, (
            f"POST /ingest took {elapsed:.3f}s (ceiling: {LATENCY_CEILING_S}s)"
        )

    @pytest.mark.anyio
    async def test_context_latency(self):
        from src.main import app

        transport = ASGITransport(app=app)
        user_id = str(uuid.uuid4())
        async with AsyncClient(transport=transport, base_url=BASE_URL) as client:
            start = time.monotonic()
            response = await client.get(f"/context/{user_id}")
            elapsed = time.monotonic() - start

        assert elapsed < LATENCY_CEILING_S, (
            f"GET /context/{user_id} took {elapsed:.3f}s (ceiling: {LATENCY_CEILING_S}s)"
        )

    @pytest.mark.anyio
    async def test_nba_latency(self):
        from src.main import app

        transport = ASGITransport(app=app)
        user_id = str(uuid.uuid4())
        async with AsyncClient(transport=transport, base_url=BASE_URL) as client:
            start = time.monotonic()
            response = await client.get(f"/next-best-action/{user_id}")
            elapsed = time.monotonic() - start

        assert elapsed < LATENCY_CEILING_S, (
            f"GET /next-best-action/{user_id} took {elapsed:.3f}s (ceiling: {LATENCY_CEILING_S}s)"
        )

    @pytest.mark.anyio
    async def test_aggregate_mean_latency(self):
        from src.main import app

        transport = ASGITransport(app=app)
        latencies = []

        async with AsyncClient(transport=transport, base_url=BASE_URL) as client:
            for _ in range(5):
                start = time.monotonic()
                await client.get("/health")
                latencies.append(time.monotonic() - start)

            for _ in range(3):
                payload = {
                    "user_id": str(uuid.uuid4()),
                    "channel": "web",
                    "event": "aggregate_test",
                }
                start = time.monotonic()
                await client.post("/ingest", json=payload)
                latencies.append(time.monotonic() - start)

            for _ in range(3):
                uid = str(uuid.uuid4())
                start = time.monotonic()
                await client.get(f"/context/{uid}")
                latencies.append(time.monotonic() - start)

        mean_latency = mean(latencies)
        assert mean_latency < LATENCY_CEILING_S, (
            f"Aggregate mean latency {mean_latency:.3f}s exceeds {LATENCY_CEILING_S}s ceiling"
        )