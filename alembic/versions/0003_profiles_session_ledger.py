"""customer_profiles, session_registry, cross_channel_ledger

Revision ID: 0003_profiles_session_ledger
Revises: 0002_sprint2_extensions
Create Date: 2026-06-04 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg


revision: str = "0003_profiles_session_ledger"
down_revision: Union[str, Sequence[str], None] = "0002_sprint2_extensions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # customer_profiles
    op.create_table(
        "customer_profiles",
        sa.Column("id", sa.UUID(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("external_id", sa.String(150), nullable=True, unique=True),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("email", sa.String(255), nullable=True),
        sa.Column("phone", sa.String(50), nullable=True),
        sa.Column("document_id", sa.String(20), nullable=True),
        sa.Column("active_contract_status", sa.String(50), server_default=sa.text("'active'"), nullable=True),
        sa.Column("tenure_months", sa.Integer(), server_default=sa.text("0"), nullable=True),
        sa.Column("preferences", pg.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("metadata", pg.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_customer_profiles_external_id", "customer_profiles", ["external_id"])
    op.create_index("idx_customer_profiles_email", "customer_profiles", ["email"])
    op.create_index("idx_customer_profiles_document_id", "customer_profiles", ["document_id"])
    op.create_index("idx_customer_profiles_jsonb_meta", "customer_profiles", ["metadata"], postgresql_using="gin")
    op.create_index("idx_customer_profiles_jsonb_prefs", "customer_profiles", ["preferences"], postgresql_using="gin")

    # session_registry
    op.create_table(
        "session_registry",
        sa.Column("id", sa.UUID(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("session_id", sa.String(200), nullable=False, unique=True),
        sa.Column("user_id", sa.UUID(), sa.ForeignKey("customer_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("channel", sa.String(50), nullable=False),
        sa.Column("status", sa.String(20), server_default=sa.text("'active'"), nullable=False),
        sa.Column("ip_address", sa.String(50), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("context", pg.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("last_intent", sa.String(100), nullable=True),
        sa.Column("handoff_pending", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("handoff_reason", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("last_activity", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_session_registry_sid", "session_registry", ["session_id"])
    op.create_index("idx_session_registry_user_id", "session_registry", ["user_id"])
    op.create_index("idx_session_registry_status", "session_registry", ["status"])
    op.create_index("idx_session_registry_channel", "session_registry", ["channel"])
    op.create_index("idx_session_registry_last_activity", "session_registry", ["last_activity"])
    op.create_index("idx_session_registry_context_gin", "session_registry", ["context"], postgresql_using="gin")
    op.create_index(
        "idx_session_registry_handoff_pending",
        "session_registry",
        ["handoff_pending"],
        postgresql_where=sa.text("handoff_pending = true"),
    )

    # cross_channel_ledger
    op.create_table(
        "cross_channel_ledger",
        sa.Column("id", sa.UUID(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("session_id", sa.String(200), nullable=True),
        sa.Column("user_id", sa.UUID(), sa.ForeignKey("customer_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("source_channel", sa.String(50), nullable=False),
        sa.Column("target_channel", sa.String(50), nullable=True),
        sa.Column("event_type", sa.String(100), nullable=False),
        sa.Column("event_data", pg.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("context_snapshot", pg.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_ccl_session_id", "cross_channel_ledger", ["session_id"])
    op.create_index("idx_ccl_user_id", "cross_channel_ledger", ["user_id"])
    op.create_index("idx_ccl_event_type", "cross_channel_ledger", ["event_type"])
    op.create_index("idx_ccl_created_at", "cross_channel_ledger", ["created_at"])
    op.create_index("idx_ccl_source_channel", "cross_channel_ledger", ["source_channel"])
    op.create_index("idx_ccl_event_data_gin", "cross_channel_ledger", ["event_data"], postgresql_using="gin")
    op.create_index("idx_ccl_context_snapshot_gin", "cross_channel_ledger", ["context_snapshot"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_table("cross_channel_ledger")
    op.drop_table("session_registry")
    op.drop_table("customer_profiles")