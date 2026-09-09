"""
Async PostgreSQL connection test — RED commit first, then GREEN.
ATRA-38

Success conditions:
1. SELECT 1 returns 1 (async SQLAlchemy connectivity).
2. customer_journey_shadow table exists after running the latest Alembic migration.
3. Test skips cleanly if DATABASE_URL is unreachable.
"""

import asyncio
import os

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

DEFAULT_DATABASE_URL = (
    "postgresql+asyncpg://oneclaro:oneclaro_dev@localhost:5432/oneclaro"
)
DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)


def _probe_database() -> bool:
    """Synchronous wrapper to probe DB availability."""

    async def _inner() -> bool:
        try:
            engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
            async with engine.begin() as conn:
                result = await conn.execute(text("SELECT 1"))
                row = result.scalar()
            await engine.dispose()
            return row == 1
        except Exception:
            return False

    return asyncio.run(_inner())


def _get_db_url() -> str:
    """Return the DATABASE_URL (used by env.py as well)."""
    return DATABASE_URL


_probe_result: bool | None = None


def _db_available() -> bool:
    global _probe_result
    if _probe_result is None:
        _probe_result = _probe_database()
    return _probe_result


@pytest.mark.integration
def test_select_one():
    """SELECT 1 must return 1."""
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(text("SELECT 1"))
            assert result.scalar() == 1
        await engine.dispose()

    asyncio.run(_inner())


@pytest.mark.integration
def test_customer_journey_shadow_table_exists():
    """The customer_journey_shadow table must exist after migration."""
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                      AND table_name = 'customer_journey_shadow'
                    """
                )
            )
            row = result.fetchone()
        await engine.dispose()
        assert row is not None, "customer_journey_shadow table not found in public schema"

    asyncio.run(_inner())
