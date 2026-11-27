"""Administrator-controlled student activation.

Revision ID: 0011_user_activation
Revises: 0010_review_schedule
"""

from alembic import op
import sqlalchemy as sa

revision = "0011_user_activation"
down_revision = "0010_review_schedule"
branch_labels = None
depends_on = None


def upgrade():
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("users")}
    if "active" not in existing:
        op.add_column("users", sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade():
    op.drop_column("users", "active")
