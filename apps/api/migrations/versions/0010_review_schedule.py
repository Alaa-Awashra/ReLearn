"""Schedule evidence-driven reviews without automatic mastery decay.

Revision ID: 0010_review_schedule
Revises: 0009_assessment_scope
"""

from alembic import op
import sqlalchemy as sa

revision = "0010_review_schedule"
down_revision = "0009_assessment_scope"
branch_labels = None
depends_on = None


def upgrade():
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("skill_states")}
    if "review_due_at" not in existing:
        op.add_column("skill_states", sa.Column("review_due_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("skill_states", "review_due_at")
