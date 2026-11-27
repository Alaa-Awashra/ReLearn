"""Keep structured outcomes and source quotes on curriculum skill proposals.

Revision ID: 0003_skill_evidence
Revises: 0002_page_extraction
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_skill_evidence"
down_revision = "0002_page_extraction"
branch_labels = None
depends_on = None


def upgrade():
    existing = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("skills")}
    for name, column in (
        ("learning_outcome", sa.Column("learning_outcome", sa.Text(), nullable=False, server_default="")),
        ("source_evidence", sa.Column("source_evidence", sa.Text(), nullable=False, server_default="")),
        ("generation_method", sa.Column("generation_method", sa.String(30), nullable=False, server_default="manual")),
    ):
        if name not in existing:
            op.add_column("skills", column)


def downgrade():
    for name in ("generation_method", "source_evidence", "learning_outcome"):
        op.drop_column("skills", name)
