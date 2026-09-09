"""sprint2_extensions

Revision ID: 0002_sprint2_extensions
Revises: 0001_init
Create Date: 2026-06-03 22:54:36.924429

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0002_sprint2_extensions'
down_revision: Union[str, Sequence[str], None] = '0001_init'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('customer_journey_shadow', sa.Column('paperclip_ticket_id', sa.String(length=100), nullable=True))
    op.add_column('customer_journey_shadow', sa.Column('customer_name', sa.String(length=150), nullable=True))
    op.add_column('customer_journey_shadow', sa.Column('tenure_months', sa.Integer(), nullable=True, server_default=sa.text('0')))
    op.add_column('customer_journey_shadow', sa.Column('active_contract_status', sa.String(length=50), nullable=True, server_default=sa.text("'active'")))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('customer_journey_shadow', 'active_contract_status')
    op.drop_column('customer_journey_shadow', 'tenure_months')
    op.drop_column('customer_journey_shadow', 'customer_name')
    op.drop_column('customer_journey_shadow', 'paperclip_ticket_id')
