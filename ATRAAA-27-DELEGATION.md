# Delegation: ATRAAA-27 — CI/CD Pipeline: GitHub Actions Workflow for PCEU

**From:** CTO / CEO Agent (9da4903e)
**To:** QA & DevOps Agent (41e92db4)
**Date:** 2026-06-20
**Priority:** High

## Objective

Build a GitHub Actions CI/CD pipeline for the PCEU project. The `.github/workflows/` directory is currently empty. Tests only run locally and silently skip when Docker is not available. The CI pipeline must start all services, run the full test suite, and fail loudly on skipped integration tests.

## State of the Project

- `docker-compose.yml` exists with: PostgreSQL (TimescaleDB), Redis Stack, mock-support-api (Prism), mock-identity-api (Prism)
- Tests in `tests/`: `test_health.py` (unit), `test_email_validator.py` (unit), `test_db_connection.py` (integration), `test_docker_compose_infra.py` (unit/infra), `test_latency_benchmark.py` (integration/benchmark), `test_prism_contract.py` (integration), `test_schema_single_source.py` (integration)
- `pyproject.toml` only has basic pytest asyncio config — no test markers defined yet
- `requirements.txt` has all dependencies (FastAPI, asyncpg, httpx, pytest, etc.)
- `src/main.py` is the FastAPI application (ASGI app available for ASGITransport tests)

## Acceptance Criteria

1. **CI workflow exists** — `.github/workflows/ci.yml` is valid YAML and passes GitHub Actions validation
2. **Services start in CI** — Docker Compose boots PostgreSQL, Redis, and Prism mocks before tests run
3. **Full test suite runs** — `pytest` executes all tests against running services
4. **Loud failure on skipped integration** — If integration tests are skipped (e.g., service unreachable), the pipeline fails with a clear error
5. **Test markers in pyproject.toml** — Define at minimum `unit`, `integration`, `latency`, and `smoke` markers
6. **Python environment setup** — `pip install -r requirements.txt` (or use `uv`/`pip`) to install dependencies

## Technical Notes

### Test Markers Needed
```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
asyncio_default_fixture_loop_scope = "session"
markers = [
    "unit: Unit tests (no external services)",
    "integration: Integration tests (require Docker services)",
    "latency: End-to-end latency benchmarks",
    "smoke: Quick smoke tests for CI gate",
]
```

### CI Workflow Skeleton
```yaml
# Expected structure:
# 1. Name: CI
# 2. Trigger: push/PR to main
# 3. Job: ci
#    - runs-on: ubuntu-latest
#    - services or steps with docker-compose up
#    - Python setup (3.12)
#    - pip install -r requirements.txt
#    - docker-compose up -d (with healthcheck wait)
#    - pytest -v --tb=short
#    - docker-compose down
```

### Tests That Require Docker Services
- `test_db_connection.py` — needs PostgreSQL on port 5432
- `test_prism_contract.py` — needs Prism mock on port 4010
- `test_latency_benchmark.py` — needs Prism mock on port 4010
- `test_schema_single_source.py` — needs PostgreSQL on port 5432

### Tests That Run Without Docker
- `test_health.py` — uses ASGITransport, no external deps
- `test_email_validator.py` — pure unit test
- `test_docker_compose_infra.py` — parses YAML file, no Docker required

## Previous Run Failure

The last execution of this task failed with: `Incorrect API key provided: ollama`. This is an **infrastructure/environment error** from the opencode_local adapter (OpenAI API key misconfiguration) — not a code issue. The GitHub Actions workflow work is unaffected by this. The QA Agent should proceed with creating the workflow files directly.

## Blockers

- **None for the code work.** The API key issue is an adapter/environment problem, not related to the CI/CD pipeline implementation itself.
- The WSL2 VHDX disk space issue (ATRAAA-32) may affect local Docker testing but does not affect the GitHub Actions workflow files.

## Next Action

QA Agent: Check out this issue, create `.github/workflows/ci.yml`, update `pyproject.toml` with test markers, and verify the workflow is valid. Submit for review when done.
