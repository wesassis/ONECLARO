"""
Prism mock server contract validation.

Validates that the Shadow Layer API OpenAPI spec is valid and that Prism
mock responses comply with the declared schemas.

Success conditions:
1. Shadow Layer OpenAPI spec is valid YAML and contains expected paths
2. Prism mock /health returns 200 with {"status": "online"}
3. Prism mock /ingest returns 200/201 with accepted shape
4. Prism mock /context/{user_id} returns 200 with UserContext shape
5. Prism mock /next-best-action/{user_id} returns 200 with NBA shape
"""

import uuid
from pathlib import Path

import pytest
import requests
import yaml

SPEC_DIR = Path(__file__).resolve().parent.parent / "specs"
PRISM_SHADOW_URL = "http://localhost:4010"


def _prism_available() -> bool:
    try:
        r = requests.get(f"{PRISM_SHADOW_URL}/health", timeout=3)
        return r.status_code < 500
    except (requests.ConnectionError, requests.Timeout):
        return False


@pytest.mark.integration
@pytest.mark.skipif(not _prism_available(), reason="Prism mock not running")
class TestPrismContract:
    """End-to-end contract validation against Prism mock servers."""

    def test_spec_file_exists(self):
        spec = SPEC_DIR / "shadow-layer-openapi.yml"
        assert spec.exists(), "shadow-layer-openapi.yml not found"

    def test_spec_is_valid_yaml(self):
        spec = SPEC_DIR / "shadow-layer-openapi.yml"
        with open(spec) as f:
            doc = yaml.safe_load(f)
        assert doc.get("openapi", "").startswith("3."), "Must be OpenAPI 3.x"
        assert "paths" in doc, "OpenAPI spec must define paths"
        assert "/health" in doc["paths"], "Must define /health"
        assert "/ingest" in doc["paths"], "Must define /ingest"
        assert "/context/{user_id}" in doc["paths"], "Must define /context/{user_id}"
        assert "/next-best-action/{user_id}" in doc["paths"], "Must define /next-best-action/{user_id}"

    def test_prism_mock_health(self):
        r = requests.get(f"{PRISM_SHADOW_URL}/health", timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}"
        body = r.json()
        assert body.get("status") == "online", f"Unexpected body: {body}"

    def test_prism_mock_ingest(self):
        payload = {
            "user_id": str(uuid.uuid4()),
            "channel": "whatsapp",
            "event": "failed_payment",
            "metadata": {"attempts": 3, "error": "insufficient_funds"},
        }
        r = requests.post(f"{PRISM_SHADOW_URL}/ingest", json=payload, timeout=5)
        assert r.status_code in (200, 201), f"Expected 2xx, got {r.status_code}: {r.text}"
        body = r.json()
        assert body.get("status") == "accepted", f"Unexpected body: {body}"
        assert "ingested_at" in body, "Missing ingested_at timestamp"

    def test_prism_mock_ingest_validation(self):
        payload = {"user_id": "not-a-uuid", "channel": "invalid"}
        r = requests.post(f"{PRISM_SHADOW_URL}/ingest", json=payload, timeout=5)
        assert r.status_code in (400, 422), f"Expected 4xx validation, got {r.status_code}: {r.text}"

    def test_prism_mock_get_context(self):
        user_id = str(uuid.uuid4())
        r = requests.get(f"{PRISM_SHADOW_URL}/context/{user_id}", timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        body = r.json()
        assert "user_id" in body, "Missing user_id in context response"
        assert "last_channel" in body, "Missing last_channel"
        assert "current_intent" in body, "Missing current_intent"

    def test_prism_mock_next_best_action(self):
        user_id = str(uuid.uuid4())
        r = requests.get(f"{PRISM_SHADOW_URL}/next-best-action/{user_id}", timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        body = r.json()
        assert "user_id" in body, "Missing user_id in NBA response"
        assert "recommended_action" in body, "Missing recommended_action"
        assert "confidence" in body, "Missing confidence"

    def test_ingest_rejects_missing_required_field(self):
        payload = {"channel": "web", "event": "test"}
        r = requests.post(f"{PRISM_SHADOW_URL}/ingest", json=payload, timeout=5)
        assert r.status_code in (400, 422), f"Expected 4xx without user_id, got {r.status_code}"