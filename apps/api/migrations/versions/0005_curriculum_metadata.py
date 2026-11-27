"""Version and source metadata for official curriculum uploads.

Revision ID: 0005_curriculum_metadata
Revises: 0004_structured_page
"""

from alembic import op
import sqlalchemy as sa

revision = "0005_curriculum_metadata"
down_revision = "0004_structured_page"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    versions = {c["name"] for c in sa.inspect(bind).get_columns("curriculum_versions")}
    documents = {c["name"] for c in sa.inspect(bind).get_columns("documents")}
    if "edition" not in versions:
        op.add_column("curriculum_versions", sa.Column("edition", sa.String(100), nullable=False, server_default=""))
    if "academic_branch" not in versions:
        op.add_column("curriculum_versions", sa.Column("academic_branch", sa.String(100), nullable=False, server_default=""))
    if "document_type" not in documents:
        op.add_column("documents", sa.Column("document_type", sa.String(40), nullable=False, server_default="textbook"))
    if "notes" not in documents:
        op.add_column("documents", sa.Column("notes", sa.Text(), nullable=False, server_default=""))


def downgrade():
    op.drop_column("documents", "notes")
    op.drop_column("documents", "document_type")
    op.drop_column("curriculum_versions", "academic_branch")
    op.drop_column("curriculum_versions", "edition")
