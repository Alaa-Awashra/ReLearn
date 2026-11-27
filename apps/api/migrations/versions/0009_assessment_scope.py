"""Persist diagnostic curriculum context across interruption and edition changes.

Revision ID: 0009_assessment_scope
Revises: 0008_student_curriculum_version
"""

from alembic import op
import sqlalchemy as sa

revision = "0009_assessment_scope"
down_revision = "0008_student_curriculum_version"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {c["name"] for c in sa.inspect(bind).get_columns("assessments")}
    if "curriculum_version_id" not in existing:
        with op.batch_alter_table("assessments") as batch:
            batch.add_column(sa.Column("curriculum_version_id", sa.String(36), nullable=True))
            batch.add_column(sa.Column("grade", sa.Integer(), nullable=False, server_default="9"))
            batch.add_column(sa.Column("semester", sa.Integer(), nullable=False, server_default="1"))
            batch.add_column(sa.Column("academic_branch", sa.String(100), nullable=False, server_default=""))
            batch.create_foreign_key("fk_assessments_curriculum_version", "curriculum_versions",
                                     ["curriculum_version_id"], ["id"])
    for row in bind.execute(sa.text(
        "SELECT assessments.id AS assessment_id, users.curriculum_version_id, users.grade, "
        "users.semester, users.academic_branch FROM assessments "
        "JOIN users ON assessments.user_id=users.id"
    )).mappings():
        bind.execute(sa.text(
            "UPDATE assessments SET curriculum_version_id=:version_id, grade=:grade, "
            "semester=:semester, academic_branch=:branch WHERE id=:assessment_id"
        ), {"version_id": row["curriculum_version_id"], "grade": row["grade"],
            "semester": row["semester"], "branch": row["academic_branch"],
            "assessment_id": row["assessment_id"]})


def downgrade():
    with op.batch_alter_table("assessments") as batch:
        batch.drop_constraint("fk_assessments_curriculum_version", type_="foreignkey")
        batch.drop_column("academic_branch")
        batch.drop_column("semester")
        batch.drop_column("grade")
        batch.drop_column("curriculum_version_id")
