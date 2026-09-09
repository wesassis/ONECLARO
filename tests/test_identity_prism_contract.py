"""
Identity API Prism mock server contract validation.

Validates that the Identity API OpenAPI spec is valid and that Prism
mock responses comply with the declared schemas.

Success conditions:
1. Identity API OpenAPI spec is valid YAML and contains expected paths
2. Prism mock /health returns 200 with {"status": "online", "service": "mock-identity-api"}
3. Prism mock /auth/token returns 200 with access_token shape
4. Prism mock /auth/validate returns 200 with valid shape
5. Prism mock /users returns 201 with UserProfile shape
6. Prism mock /users/{user_id} returns 200 with UserProfile or 404
"""

import uuid
from pathlib import Path

import pytest
import requests
import yaml

SPEC_DIR = Path(__file__).resolve().parent.parent / "specs"
PRISM_IDENTITY_URL = "http://localhost:4011"


def _prism_available() -> bool:
    try:
        r = requests.get(f"{PRISM_IDENTITY_URL}/health", timeout=3)
        return r.status_code < 500
    except (requests.ConnectionError, requests.Timeout):
        return False


@pytest.mark.integration
@pytest.mark.skipif(not _prism_available(), reason="Prism mock identity not running")
class TestIdentityPrismContract:
    """End-to-end contract validation against the Identity Prism mock."""

    def test_spec_file_exists(self):
        spec = SPEC_DIR / "identity-api-openapi.yml"
        assert spec.exists(), "identity-api-openapi.yml not found"

    def test_spec_is_valid_yaml(self):
        spec = SPEC_DIR / "identity-api-openapi.yml"
        with open(spec) as f:
            doc = yaml.safe_load(f)
        assert doc.get("openapi", "").startswith("3."), "Must be OpenAPI 3.x"
        assert "paths" in doc, "OpenAPI spec must define paths"
        assert "/health" in doc["paths"], "Must define /health"
        assert "/auth/token" in doc["paths"], "Must define /auth/token"
        assert "/auth/validate" in doc["paths"], "Must define /auth/validate"
        assert "/users" in doc["paths"], "Must define /users"
        assert "/users/{user_id}" in doc["paths"], "Must define /users/{user_id}"

    def test_prism_mock_health(self):
        r = requests.get(f"{PRISM_IDENTITY_URL}/health", timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}"
        body = r.json()
        assert body.get("status") == "online", f"Unexpected body: {body}"
        assert body.get("service") == "mock-identity-api", f"Unexpected service: {body}"

    def test_prism_mock_auth_token(self):
        payload = {
            "client_id": "test-client",
            "client_secret": "test-secret",
            "grant_type": "client_credentials",
        }
        r = requests.post(f"{PRISM_IDENTITY_URL}/auth/token", json=payload, timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        body = r.json()
        assert "access_token" in body, "Missing access_token"
        assert "token_type" in body, "Missing token_type"
        assert "expires_in" in body, "Missing expires_in"
        assert body["token_type"] == "Bearer", f"Unexpected token_type: {body['token_type']}"

    def test_prism_mock_auth_token_rejects_missing_fields(self):
        payload = {"client_id": "test-client"}
        r = requests.post(f"{PRISM_IDENTITY_URL}/auth/token", json=payload, timeout=5)
        assert r.status_code in (400, 422), f"Expected 4xx, got {r.status_code}: {r.text}"

    def test_prism_mock_validate_token(self):
        payload = {"token": "eyJhbGciOiJIUzI1NiJ9.dGVzdA.abc123"}
        r = requests.post(f"{PRISM_IDENTITY_URL}/auth/validate", json=payload, timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        body = r.json()
        assert body.get("valid") is True, f"Expected valid=true, got: {body}"
        assert "claims" in body, "Missing claims in validate response"
        assert "sub" in body["claims"], "Missing sub in claims"
        assert "iss" in body["claims"], "Missing iss in claims"

    def test_prism_mock_register_user(self):
        payload = {
            "name": "Test User",
            "email": "test@example.com",
            "phone": "11999999999",
            "channel_preference": "whatsapp",
        }
        r = requests.post(f"{PRISM_IDENTITY_URL}/users", json=payload, timeout=5)
        assert r.status_code == 201, f"Expected 201, got {r.status_code}: {r.text}"
        body = r.json()
        assert "user_id" in body, "Missing user_id"
        assert body.get("name") == "Test User", f"Unexpected name: {body}"
        assert body.get("email") == "test@example.com", f"Unexpected email: {body}"
        assert body.get("active") is True, "Expected active=true"

    def test_prism_mock_register_user_rejects_missing_required(self):
        payload = {"name": "Incomplete User"}
        r = requests.post(f"{PRISM_IDENTITY_URL}/users", json=payload, timeout=5)
        assert r.status_code in (400, 422), f"Expected 4xx, got {r.status_code}: {r.text}"

    def test_prism_mock_get_user(self):
        user_id = str(uuid.uuid4())
        r = requests.get(f"{PRISM_IDENTITY_URL}/users/{user_id}", timeout=5)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        body = r.json()
        assert "user_id" in body, "Missing user_id"
        assert "name" in body, "Missing name"
        assert "email" in body, "Missing email"
        assert "created_at" in body, "Missing created_at"
        assert "active" in body, "Missing active"