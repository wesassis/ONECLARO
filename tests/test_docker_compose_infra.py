"""
Test-first validation for docker-compose.yml (PostgreSQL 16 + Redis Stack)

This file validates the compose specification against the STACK.md requirements
without requiring Docker daemon or docker-compose CLI.

Success conditions:
1. docker-compose.yml is valid YAML and contains services 'db' and 'redis'
2. db uses image timescale/timescaledb:latest-pg16
3. db exposes port 5432 and has healthcheck defined
4. redis uses image redis/redis-stack:latest and exposes ports 6379 and 8001
5. Both services share the same bridge network
6. Volumes are defined with local driver
"""

import os
import re
import sys
from pathlib import Path

import pytest


def load_yaml(path: Path) -> dict:
    """Minimal YAML loader sufficient for our compose file."""
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    root: dict = {}
    # Stack holds tuples of (dict_ref, list_ref, indent)
    # We track current dict context and current list context.
    stack: list[tuple[dict | None, list | None, int]] = [(root, None, -1)]

    def unquote(val: str) -> str:
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            return val[1:-1]
        return val

    i = 0
    while i < len(lines):
        raw = lines[i]
        stripped = raw.rstrip()
        if not stripped or stripped.startswith("#"):
            i += 1
            continue
        indent = len(raw) - len(raw.lstrip())
        value = stripped.strip()

        # Pop context until we find appropriate parent
        while stack and indent <= stack[-1][2]:
            stack.pop()
        parent_dict, parent_list, parent_indent = stack[-1]

        if value.startswith("-"):
            item_val = value[1:].strip()
            if ":" in item_val:
                key, val = item_val.split(":", 1)
                key = key.strip()
                val = val.strip()
                if parent_list is not None:
                    if not val:
                        new_d = {}
                        parent_list.append(new_d)
                        stack.append((new_d, None, indent))
                    else:
                        parent_list.append({key: unquote(val)})
                else:
                    # shouldn't happen for valid compose
                    pass
            else:
                if parent_list is not None:
                    parent_list.append(unquote(item_val))
        else:
            if ":" in value:
                key, val = value.split(":", 1)
                key = key.strip()
                val = val.strip()
                if parent_dict is not None:
                    if not val:
                        new_obj: dict | list
                        next_line = lines[i + 1].strip() if i + 1 < len(lines) else ""
                        if next_line.startswith("-"):
                            new_obj = []
                        else:
                            new_obj = {}
                        parent_dict[key] = new_obj
                        stack.append((new_obj if isinstance(new_obj, dict) else parent_dict,
                                      new_obj if isinstance(new_obj, list) else None,
                                      indent))
                    else:
                        parent_dict[key] = unquote(val)
        i += 1
    return root


@pytest.mark.unit
def test_compose_yaml_syntax():
    compose_path = Path(__file__).resolve().parent.parent / "docker-compose.yml"
    assert compose_path.exists(), f"docker-compose.yml not found at {compose_path}"
    data = load_yaml(compose_path)
    assert "services" in data, "Missing 'services' key"


@pytest.fixture(scope="session")
def compose_data() -> dict:
    compose_path = Path(__file__).resolve().parent.parent / "docker-compose.yml"
    assert compose_path.exists(), f"docker-compose.yml not found at {compose_path}"
    return load_yaml(compose_path)


@pytest.mark.unit
def test_postgres_service(compose_data: dict):
    services = compose_data["services"]
    assert "db" in services, "Missing 'db' service"
    db = services["db"]
    assert db.get("image") == "timescale/timescaledb:latest-pg16", \
        f"Unexpected DB image: {db.get('image')}"
    ports = db.get("ports", [])
    assert any("5432" in str(p) for p in ports), "DB must expose port 5432"
    assert "healthcheck" in db, "DB healthcheck required for Temporal resilience"
    hc = db["healthcheck"]
    assert hc.get("test") is not None, "DB healthcheck test must be defined"
    env = db.get("environment", {})
    assert env.get("POSTGRES_DB") == "${POSTGRES_DB:-oneclaro}", \
        f"POSTGRES_DB default must be 'oneclaro', got: {env.get('POSTGRES_DB')}"
    assert env.get("POSTGRES_USER") == "${POSTGRES_USER:-oneclaro}", \
        f"POSTGRES_USER default must be 'oneclaro', got: {env.get('POSTGRES_USER')}"
    hc = db.get("healthcheck", {})
    hc_test = " ".join(hc.get("test", [])) if isinstance(hc.get("test"), list) else str(hc.get("test", ""))
    assert "-d oneclaro" in hc_test or "-d ${POSTGRES_DB:-oneclaro}" in hc_test, \
        f"Healthcheck must target DB 'oneclaro', got test: {hc_test}"


@pytest.mark.unit
def test_redis_service(compose_data: dict):
    services = compose_data["services"]
    assert "redis" in services, "Missing 'redis' service"
    redis = services["redis"]
    assert redis.get("image") == "redis/redis-stack:latest", \
        f"Unexpected Redis image: {redis.get('image')}"
    ports = redis.get("ports", [])
    assert any("6379" in str(p) for p in ports), "Redis must expose port 6379"
    assert any("8001" in str(p) for p in ports), "Redis Stack must expose port 8001 (RedisInsight UI)"
    assert "healthcheck" in redis, "Redis healthcheck required"


@pytest.mark.unit
def test_shared_network(compose_data: dict):
    services = compose_data["services"]
    db_net = services["db"].get("networks", [])
    redis_net = services["redis"].get("networks", [])
    assert any(n in redis_net for n in db_net), "db and redis must share at least one network"
    networks = compose_data.get("networks", {})
    shared = next((n for n in db_net if n in networks), None)
    assert shared is not None, "Shared network must be defined in networks"
    assert networks[shared].get("driver") == "bridge", "Network must use bridge driver"


@pytest.mark.unit
def test_volumes(compose_data: dict):
    vols = compose_data.get("volumes", {})
    assert "postgres_data" in vols, "Missing postgres_data volume"
    assert "redis_data" in vols, "Missing redis_data volume"
    assert vols["postgres_data"].get("driver") == "local", "postgres_data must be local driver"
    assert vols["redis_data"].get("driver") == "local", "redis_data must be local driver"


@pytest.mark.unit
def test_network_name_pceu_mesh(compose_data: dict):
    networks = compose_data.get("networks", {})
    assert "pceu-mesh" in networks, "Network must be named 'pceu-mesh'"
    assert networks["pceu-mesh"].get("driver") == "bridge", "pceu-mesh must use bridge driver"


@pytest.mark.unit
def test_mock_support_api_service(compose_data: dict):
    services = compose_data["services"]
    assert "mock-support-api" in services, "Missing 'mock-support-api' service"
    svc = services["mock-support-api"]
    assert svc.get("image") == "stoplight/prism:5", \
        f"Unexpected mock-support-api image: {svc.get('image')}"
    ports = svc.get("ports", [])
    assert any("4010" in str(p) for p in ports), "mock-support-api must expose port 4010"
    networks = svc.get("networks", [])
    assert "pceu-mesh" in networks, "mock-support-api must be on pceu-mesh network"


@pytest.mark.unit
def test_mock_identity_api_service(compose_data: dict):
    services = compose_data["services"]
    assert "mock-identity-api" in services, "Missing 'mock-identity-api' service"
    svc = services["mock-identity-api"]
    assert svc.get("image") == "stoplight/prism:5", \
        f"Unexpected mock-identity-api image: {svc.get('image')}"
    ports = svc.get("ports", [])
    assert any("4011" in str(p) for p in ports), "mock-identity-api must expose port 4011"
    networks = svc.get("networks", [])
    assert "pceu-mesh" in networks, "mock-identity-api must be on pceu-mesh network"


@pytest.mark.unit
def test_all_services_on_pceu_mesh(compose_data: dict):
    services = compose_data["services"]
    for name, svc in services.items():
        nets = svc.get("networks", [])
        assert "pceu-mesh" in nets, f"Service '{name}' must be on pceu-mesh network"


@pytest.mark.unit
def test_init_script_exists():
    init_path = Path(__file__).resolve().parent.parent / "init-scripts" / "01_init_shadow_layer.sh"
    assert init_path.exists(), "Shadow layer init script must exist"
    content = init_path.read_text()
    assert "CREATE SCHEMA" in content or "create schema" in content, "Init script must create schema"
    assert "customer_journey_shadow" not in content, \
        "Init script must NOT define customer_journey_shadow; Alembic owns the table"


def main():
    data = test_compose_yaml_syntax()
    test_postgres_service(data)
    test_redis_service(data)
    test_shared_network(data)
    test_network_name_pceu_mesh(data)
    test_mock_support_api_service(data)
    test_mock_identity_api_service(data)
    test_all_services_on_pceu_mesh(data)
    test_volumes(data)
    test_init_script_exists()
    print("All docker-compose tests passed.")


if __name__ == "__main__":
    main()
