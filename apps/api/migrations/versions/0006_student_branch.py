"""Student-selected academic branch from published curriculum metadata.

Revision ID: 0006_student_branch
Revises: 0005_curriculum_metadata
"""

from alembic import op
import sqlalchemy as sa

revision = "0006_student_branch"
down_revision = "0005_curriculum_metadata"
branch_labels = None
depends_on = None


def upgrade():
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("users")}
    if "academic_branch" not in existing:
        op.add_column("users", sa.Column("academic_branch", sa.String(100), nullable=False, server_default=""))


def downgrade():
    op.drop_column("users", "academic_branch")
