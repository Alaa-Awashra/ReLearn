"""Remove only temporary admin-student browser fixtures from local SQLite."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps" / "api"))

from app.db import SessionLocal, engine
from app.models import Assessment, AuditLog, LearningEvent, SkillState, User

if engine.url.get_backend_name() != "sqlite":
    raise SystemExit("This cleanup script only runs against local SQLite")

db = SessionLocal()
try:
    for student in [row for row in db.query(User).all()
                    if row.role == "student" and row.username.startswith("admin_ui_")]:
        for model in (Assessment, LearningEvent, SkillState):
            db.query(model).filter_by(user_id=student.id).delete()
        for log in db.query(AuditLog).all():
            if log.detail.get("student_id") == student.id:
                db.delete(log)
        db.delete(student)
    db.commit()
finally:
    db.close()
