"""Track how each PDF page was extracted and whether it needs review.

Revision ID: 0002_page_extraction
Revises: 0001_initial
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_page_extraction"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    # 0001 used metadata.create_all, so a fresh install may already have these
    # columns while an older database needs them added explicitly.
    existing = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("document_pages")}
    if "extraction_method" not in existing:
        op.add_column(
            "document_pages",
            sa.Column("extraction_method", sa.String(30), nullable=False, server_default="pdf_text"),
        )
    if "review_required" not in existing:
        op.add_column(
            "document_pages",
            sa.Column("review_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        )


def downgrade():
    op.drop_column("document_pages", "review_required")
    op.drop_column("document_pages", "extraction_method")
