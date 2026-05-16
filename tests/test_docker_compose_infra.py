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


def test_compose_yaml_syntax():
    compose_path = Path(__file__).resolve().parent.parent / "docker-compose.yml"
    assert compose_path.exists(), f"docker-compose.yml not found at {compose_path}"
    data = load_yaml(compose_path)
    assert "services" in data, "Missing 'services' key"
    return data


def test_postgres_service(data: dict):
    services = data["services"]
    assert "db" in services, "Missing 'db' service"
    db = services["db"]
    assert db.get("image") == "timescale/timescaledb:latest-pg16", \
        f"Unexpected DB image: {db.get('image')}"
    ports = db.get("ports", [])
    assert any("5432" in str(p) for p in ports), "DB must expose port 5432"
    assert "healthcheck" in db, "DB healthcheck required for Temporal resilience"
    hc = db["healthcheck"]
    assert hc.get("test") is not None, "DB healthcheck test must be defined"
    return db


def test_redis_service(data: dict):
    services = data["services"]
    assert "redis" in services, "Missing 'redis' service"
    redis = services["redis"]
    assert redis.get("image") == "redis/redis-stack:latest", \
        f"Unexpected Redis image: {redis.get('image')}"
    ports = redis.get("ports", [])
    assert any("6379" in str(p) for p in ports), "Redis must expose port 6379"
    assert any("8001" in str(p) for p in ports), "Redis Stack must expose port 8001 (RedisInsight UI)"
    assert "healthcheck" in redis, "Redis healthcheck required"
    return redis


def test_shared_network(data: dict):
    services = data["services"]
    db_net = services["db"].get("networks", [])
    redis_net = services["redis"].get("networks", [])
    assert any(n in redis_net for n in db_net), "db and redis must share at least one network"
    networks = data.get("networks", {})
    shared = next((n for n in db_net if n in networks), None)
    assert shared is not None, "Shared network must be defined in networks"
    assert networks[shared].get("driver") == "bridge", "Network must use bridge driver"


def test_volumes(data: dict):
    vols = data.get("volumes", {})
    assert "postgres_data" in vols, "Missing postgres_data volume"
    assert "redis_data" in vols, "Missing redis_data volume"
    assert vols["postgres_data"].get("driver") == "local", "postgres_data must be local driver"
    assert vols["redis_data"].get("driver") == "local", "redis_data must be local driver"


def test_init_script_exists():
    init_path = Path(__file__).resolve().parent.parent / "init-scripts" / "01_init_shadow_layer.sh"
    assert init_path.exists(), "Shadow layer init script must exist"
    content = init_path.read_text()
    assert "CREATE SCHEMA" in content or "create schema" in content, "Init script must create schema"


def main():
    data = test_compose_yaml_syntax()
    test_postgres_service(data)
    test_redis_service(data)
    test_shared_network(data)
    test_volumes(data)
    test_init_script_exists()
    print("All docker-compose tests passed.")


if __name__ == "__main__":
    main()
