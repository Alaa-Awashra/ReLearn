"""Pin a student's target curriculum edition.

Revision ID: 0008_student_curriculum_version
Revises: 0007_student_target
"""

from alembic import op
import sqlalchemy as sa

revision = "0008_student_curriculum_version"
down_revision = "0007_student_target"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {c["name"] for c in sa.inspect(bind).get_columns("users")}
    if "curriculum_version_id" not in existing:
        with op.batch_alter_table("users") as batch:
            batch.add_column(sa.Column("curriculum_version_id", sa.String(36), nullable=True))
            batch.create_foreign_key("fk_users_curriculum_version", "curriculum_versions",
                                     ["curriculum_version_id"], ["id"])
    versions = [dict(row) for row in bind.execute(sa.text(
        "SELECT id, grade, semester, academic_branch FROM curriculum_versions WHERE status='published'"
    )).mappings()]
    for user in bind.execute(sa.text(
        "SELECT id, grade, semester, academic_branch FROM users WHERE role='student'"
    )).mappings():
        matches = [version for version in versions if version["grade"] == user["grade"]
                   and version["semester"] in (0, user["semester"])
                   and version["academic_branch"] in ("", user["academic_branch"])]
        if len(matches) == 1:
            bind.execute(sa.text("UPDATE users SET curriculum_version_id=:version_id WHERE id=:user_id"),
                         {"version_id": matches[0]["id"], "user_id": user["id"]})


def downgrade():
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_curriculum_version", type_="foreignkey")
        batch.drop_column("curriculum_version_id")
