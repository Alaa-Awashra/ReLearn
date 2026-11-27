"""Student-selected current-grade target skill.

Revision ID: 0007_student_target
Revises: 0006_student_branch
"""

from alembic import op
import sqlalchemy as sa

revision = "0007_student_target"
down_revision = "0006_student_branch"
branch_labels = None
depends_on = None


def upgrade():
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("users")}
    if "target_skill_id" not in existing:
        with op.batch_alter_table("users") as batch:
            batch.add_column(sa.Column("target_skill_id", sa.String(36), nullable=True))
            batch.create_foreign_key("fk_users_target_skill", "skills", ["target_skill_id"], ["id"])


def downgrade():
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_target_skill", type_="foreignkey")
        batch.drop_column("target_skill_id")
