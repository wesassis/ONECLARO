"""30-day retention trigger for cross_channel_ledger

Revision ID: 0004_cross_channel_retention_trigger
Revises: 0003_profiles_session_ledger
Create Date: 2026-06-04 12:30:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "0004_retention_trigger"
down_revision: Union[str, Sequence[str], None] = "0003_profiles_session_ledger"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TRIGGER_FUNC_NAME = "trg_retention_cross_channel_ledger"
TRIGGER_NAME = "enforce_30_day_retention"


def upgrade() -> None:
    op.execute(
        f"""
        CREATE OR REPLACE FUNCTION {TRIGGER_FUNC_NAME}()
        RETURNS TRIGGER AS $$
        BEGIN
            DELETE FROM cross_channel_ledger
            WHERE created_at < NOW() - INTERVAL '30 days';
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute(
        f"""
        CREATE TRIGGER {TRIGGER_NAME}
        AFTER INSERT ON cross_channel_ledger
        FOR EACH STATEMENT
        EXECUTE FUNCTION {TRIGGER_FUNC_NAME}();
        """
    )


def downgrade() -> None:
    op.execute(f"DROP TRIGGER IF EXISTS {TRIGGER_NAME} ON cross_channel_ledger")
    op.execute(f"DROP FUNCTION IF EXISTS {TRIGGER_FUNC_NAME}")