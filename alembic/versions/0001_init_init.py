"""init

Revision ID: 0001_init
Revises:
Create Date: 2026-05-16 03:38:15.201222

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg


# revision identifiers, used by Alembic.
revision: str = '0001_init'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the customer_journey_shadow table per SPEC.md §4."""
    op.create_table(
        'customer_journey_shadow',
        sa.Column('user_id', sa.UUID(), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('last_channel', sa.Text(), nullable=False),
        sa.Column('current_intent', sa.Text(), nullable=False),
        sa.Column('emotional_score', sa.SmallInteger(), sa.CheckConstraint('emotional_score BETWEEN 0 AND 100')),
        sa.Column('context_metadata', pg.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('NOW()')),
    )
    op.create_index('idx_customer_journey_state', 'customer_journey_shadow', ['current_intent'])
    op.create_index('idx_customer_journey_jsonb', 'customer_journey_shadow', ['context_metadata'], postgresql_using='gin')


def downgrade() -> None:
    """Drop the customer_journey_shadow table."""
    op.drop_index('idx_customer_journey_jsonb', table_name='customer_journey_shadow')
    op.drop_index('idx_customer_journey_state', table_name='customer_journey_shadow')
    op.drop_table('customer_journey_shadow')
