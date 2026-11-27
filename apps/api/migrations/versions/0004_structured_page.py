"""Retain Docling structure alongside raw PDF page text.

Revision ID: 0004_structured_page
Revises: 0003_skill_evidence
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_structured_page"
down_revision = "0003_skill_evidence"
branch_labels = None
depends_on = None


def upgrade():
    existing = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("document_pages")}
    if "structured_text" not in existing:
        op.add_column("document_pages", sa.Column("structured_text", sa.Text(), nullable=False, server_default=""))


def downgrade():
    op.drop_column("document_pages", "structured_text")
