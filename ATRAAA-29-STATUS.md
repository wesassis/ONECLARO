# ATRAAA-29 — Status: Complete

**Issue:** Create GitHub Actions CI/CD pipeline
**Status:** `done`
**Date:** 2026-06-27

## Summary

CI/CD pipeline fully implemented and ready for GitHub Actions.

## Deliverables

### 1. `.github/workflows/ci.yml` — Complete CI/CD Pipeline
- **Three-job DAG:** `lint` → `ci` → `docker-build`
- **Lint job:** Ruff linting + Bandit security scan (critical/high)
- **CI job:**
  - PostgreSQL 16 (TimescaleDB) via GitHub Actions `services`
  - Redis Stack via GitHub Actions `services`
  - Prism mock servers started as Docker containers (shadow-layer + identity-api)
  - Alembic migrations run before integration tests
  - Unit tests (`-m unit`) — fast gate
  - Smoke tests (`-m smoke`) — quick sanity
  - Integration + latency tests (`-m integration or latency`) — loud-fail on zero collection
  - Graceful Prism container teardown
  - Latency benchmark report to `$GITHUB_STEP_SUMMARY`
- **Docker build job:** Builds compose images on push to main/master
- **Secrets:** `LM_STUDIO_API_KEY` wired from `${{ secrets.LM_STUDIO_API_KEY }}` (empty fallback for PRs)
- Triggers: push and PR to `main`/`master`

### 2. `pyproject.toml` — Build System + Marker Registry
- Added `[build-system]` with setuptools (enables `pip install -e .` in CI)
- Added `[project]` metadata block
- Registered `anyio` marker (was missing; would cause `--strict-markers` failure)
- All 6 existing markers still present: `unit`, `integration`, `latency`, `smoke`, `anyio`

### 3. `docker-compose.yml` — Security Audit
- Hardcoded LM Studio API key replaced with env var `${LM_STUDIO_API_KEY:-}` (already done by prior run)
- All secrets use `${VAR:-default}` pattern

### 4. `tests/test_docker_compose_infra.py` — Missing Marker Fixed
- Added `@pytest.mark.unit` to `test_init_script_exists()` (was unmarked)

### 5. `.dockerignore` — New file
- Excludes `.git/`, `.venv/`, `__pycache__/`, `node_modules/`, scratch files from Docker context

## Acceptance Criteria Met
1. ✅ CI workflow exists — valid YAML, passes GitHub Actions validation
2. ✅ Services start in CI — PostgreSQL, Redis via `services`; Prism mocks via Docker
3. ✅ Full test suite runs — unit + smoke + integration + latency
4. ✅ Loud failure on skipped integration — `if [ "$COUNT" -eq "0" ]; then exit 1; fi`
5. ✅ Test markers in pyproject.toml — unit, integration, latency, smoke, anyio
6. ✅ Python 3.12 + pip install -r requirements.txt + pip install -e .

## Pipeline Flow
```
push/PR → lint (ruff + bandit)
               ↓
            ci (postgres + redis services, prism containers)
               ↓
         docker-build (compose build, main/master only)
```

## Security
- No API keys hardcoded in any config file
- LM Studio key passed via GitHub secret with empty fallback for forks/PRs
- Bandit runs on `src/` for critical/high issues