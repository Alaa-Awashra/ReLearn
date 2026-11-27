"""Temporary local SQLite fixture for the edition-selector browser test only."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps" / "api"))

from app.db import SessionLocal, engine
from app.models import Assessment, CurriculumVersion, LearningEvent, Lesson, Question, Skill, SkillState, User

TITLE = "Synthetic UI edition fixture"


def cleanup(db):
    students = [student for student in db.query(User).all()
                if student.username.startswith("edition_ui_")]
    for student in students:
        for model in (LearningEvent, SkillState, Assessment):
            db.query(model).filter_by(user_id=student.id).delete()
        db.delete(student)
    db.flush()
    for version in db.query(CurriculumVersion).filter_by(title=TITLE).all():
        for skill in db.query(Skill).filter_by(version_id=version.id).all():
            db.query(Question).filter_by(skill_id=skill.id).delete()
            db.query(Lesson).filter_by(skill_id=skill.id).delete()
            db.delete(skill)
        db.flush()
        db.delete(version)
    db.commit()


def main():
    if engine.url.get_backend_name() != "sqlite":
        raise SystemExit("The browser fixture only runs against local SQLite")
    if len(sys.argv) != 2 or sys.argv[1] not in ("setup", "cleanup"):
        raise SystemExit("Usage: edition-fixture.py setup|cleanup")
    db = SessionLocal()
    try:
        cleanup(db)
        if sys.argv[1] == "setup":
            version = CurriculumVersion(title=TITLE, grade=9, semester=1,
                                        academic_year="synthetic-ui-test", edition="fixture",
                                        status="published", is_demo=True)
            db.add(version)
            db.flush()
            skill = Skill(version_id=version.id, title="Synthetic edition skill",
                          grade=9, status="published")
            db.add(skill)
            db.flush()
            db.add(Lesson(skill_id=skill.id, title="Synthetic edition lesson",
                          explanation="Synthetic test content", example="1 + 1 = 2", status="published"))
            db.add_all([
                Question(skill_id=skill.id, prompt="1 + 1 = ?", answer="2",
                         purpose="diagnostic", status="published"),
                Question(skill_id=skill.id, prompt="2 + 2 = ?", answer="4",
                         purpose="practice", status="published"),
            ])
            db.commit()
            print(version.id)
    finally:
        db.close()


if __name__ == "__main__":
    main()
