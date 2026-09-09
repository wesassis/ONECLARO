"""
Schema single-source-of-truth validation.
ATRA-41

Success conditions:
1. After alembic upgrade head, customer_journey_shadow exists ONLY in public schema.
2. Init-scripts must NOT create a duplicate in shadow_layer (or any other) schema.
3. Column names match SPEC.md §4 (Alembic is source of truth).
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


_probe_result = None


def _db_available() -> bool:
    global _probe_result
    if _probe_result is None:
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
        _probe_result = asyncio.run(_inner())
    return _probe_result


@pytest.mark.integration
def test_customer_journey_shadow_single_source():
    """
    After migrations, customer_journey_shadow must exist in public schema
    and nowhere else.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT table_schema
                    FROM information_schema.tables
                    WHERE table_name = 'customer_journey_shadow'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()

        schemas = {r[0] for r in rows}
        assert schemas == {"public"}, (
            f"customer_journey_shadow must exist ONLY in 'public' schema, "
            f"found in: {schemas}"
        )

    asyncio.run(_inner())


@pytest.mark.integration
def test_customer_journey_shadow_columns_match_alembic():
    """
    Column names must match the Alembic 0001_init revision (SPEC.md §4 source of truth).
    Expected: user_id, last_channel, current_intent, context_metadata, updated_at
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    expected_columns = {
        "user_id",
        "last_channel",
        "current_intent",
        "context_metadata",
        "updated_at",
        "paperclip_ticket_id",
        "customer_name",
        "tenure_months",
        "active_contract_status",
    }

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'customer_journey_shadow'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()

        actual_columns = {r[0] for r in rows}
        assert actual_columns == expected_columns, (
            f"customer_journey_shadow columns mismatch.\n"
            f"Expected: {expected_columns}\n"
            f"Actual:   {actual_columns}"
        )

    asyncio.run(_inner())


_NEW_TABLES = {"customer_profiles", "session_registry", "cross_channel_ledger"}


@pytest.mark.integration
def test_new_tables_single_source():
    """
    After 0003 migration, all new tables must exist in public schema and
    nowhere else.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            for table in _NEW_TABLES:
                result = await conn.execute(
                    text(
                        """
                        SELECT table_schema
                        FROM information_schema.tables
                        WHERE table_name = :t
                        """
                    ),
                    {"t": table},
                )
                rows = result.fetchall()
                schemas = {r[0] for r in rows}
                assert schemas == {"public"}, (
                    f"{table} must exist ONLY in 'public' schema, found in: {schemas}"
                )
        await engine.dispose()

    asyncio.run(_inner())


@pytest.mark.integration
def test_customer_profiles_columns_match_alembic():
    """
    Column names must match the Alembic 0003 migration.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    expected = {
        "id", "external_id", "full_name", "email", "phone", "document_id",
        "active_contract_status", "tenure_months", "preferences", "metadata",
        "created_at", "updated_at",
    }

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'customer_profiles'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()
        actual = {r[0] for r in rows}
        assert actual == expected, (
            f"customer_profiles columns mismatch.\n"
            f"Expected: {expected}\n"
            f"Actual:   {actual}"
        )

    asyncio.run(_inner())


@pytest.mark.integration
def test_session_registry_columns_match_alembic():
    """
    Column names must match the Alembic 0003 migration.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    expected = {
        "id", "session_id", "user_id", "channel", "status", "ip_address",
        "user_agent", "context", "last_intent", "handoff_pending",
        "handoff_reason", "started_at", "last_activity", "ended_at",
    }

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'session_registry'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()
        actual = {r[0] for r in rows}
        assert actual == expected, (
            f"session_registry columns mismatch.\n"
            f"Expected: {expected}\n"
            f"Actual:   {actual}"
        )

    asyncio.run(_inner())


@pytest.mark.integration
def test_cross_channel_ledger_columns_match_alembic():
    """
    Column names must match the Alembic 0003 migration.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    expected = {
        "id", "session_id", "user_id", "source_channel", "target_channel",
        "event_type", "event_data", "context_snapshot", "created_at",
    }

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'cross_channel_ledger'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()
        actual = {r[0] for r in rows}
        assert actual == expected, (
            f"cross_channel_ledger columns mismatch.\n"
            f"Expected: {expected}\n"
            f"Actual:   {actual}"
        )

    asyncio.run(_inner())


@pytest.mark.integration
def test_cross_channel_ledger_retention_trigger():
    """
    Verify that the 30-day retention trigger exists on cross_channel_ledger.
    The trigger 'enforce_30_day_retention' must be registered on INSERT.
    """
    if not _db_available():
        pytest.skip("DATABASE_URL is unreachable — skipping integration test")

    async def _inner():
        engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
        async with engine.begin() as conn:
            result = await conn.execute(
                text(
                    """
                    SELECT trigger_name, event_manipulation
                    FROM information_schema.triggers
                    WHERE event_object_table = 'cross_channel_ledger'
                    """
                )
            )
            rows = result.fetchall()
        await engine.dispose()

        trigger_names = {r[0] for r in rows}
        assert "enforce_30_day_retention" in trigger_names, (
            f"Expected trigger 'enforce_30_day_retention' on "
            f"cross_channel_ledger, found: {trigger_names}"
        )

    asyncio.run(_inner())
