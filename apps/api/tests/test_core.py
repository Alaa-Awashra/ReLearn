import os
import tempfile
import atexit
from pathlib import Path
from datetime import timedelta
from uuid import uuid4

_tmp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(_tmp.name) / "test.db").replace(
    "\\", "/"
)
os.environ["SECRET_KEY"] = "test-secret-only"

from fastapi.testclient import TestClient
from argon2 import PasswordHasher
from app.main import app
from app.db import SessionLocal, engine
from app.seed import seed
from app.models import User, Question, Skill, Lesson, SkillState
from app.algorithms import (
    bkt_update,
    check_answer,
    validate_edge,
    recovery_plan,
    status,
    next_question,
    graph,
    readiness_skill_ids,
)
import networkx as nx

atexit.register(engine.dispose)

seed()
db = SessionLocal()
db.add(
    User(
        username="administrator",
        password_hash=PasswordHasher().hash("AdminPassword123!"),
        role="admin",
        onboarding_done=True,
    )
)
db.commit()
db.close()
client = TestClient(app)


def auth(username, password):
    response = client.post(
        "/api/auth/login", json={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": "Bearer " + response.json()["token"]}


def test_bkt_and_unknown():
    assert bkt_update(0.25, True) > 0.25
    assert bkt_update(0.25, False) < 0.25
    assert bkt_update(0.25, True, learning=True) > bkt_update(0.25, True)
    assert status(None) == "unknown"


def test_admin_student_creation_and_immediate_deactivation():
    from app.models import AuditLog

    administrator = auth("administrator", "AdminPassword123!")
    student_headers = auth("demo_a", "Demo12345!")
    username = "admin_created_" + uuid4().hex[:10]
    payload = {"username": username, "password": "StudentPass123!", "grade": 8}
    assert client.post("/api/admin/students", headers=student_headers, json=payload).status_code == 403
    created = client.post("/api/admin/students", headers=administrator, json=payload)
    assert created.status_code == 200 and created.json()["grade"] == 8
    listed = client.get("/api/admin/students", headers=administrator,
                        params={"search": username, "limit": 1, "offset": 0})
    assert listed.status_code == 200 and [row["username"] for row in listed.json()] == [username]
    assert client.get("/api/admin/students", headers=administrator,
                      params={"search": username, "limit": 1, "offset": 1}).json() == []
    assert client.post("/api/admin/students", headers=administrator, json=payload).status_code == 409
    login_response = client.post("/api/auth/login", json={"username": username, "password": payload["password"]})
    assert login_response.status_code == 200
    personal_headers = {"Authorization": "Bearer " + login_response.json()["token"]}
    assert client.get("/api/student/profile", headers=personal_headers).status_code == 200
    student_id = created.json()["id"]
    disabled = client.patch(f"/api/admin/students/{student_id}/active", headers=administrator,
                            json={"active": False})
    assert disabled.status_code == 200 and not disabled.json()["active"]
    assert client.get("/api/student/profile", headers=personal_headers).status_code == 401
    assert client.post("/api/auth/login", json={"username": username,
                                                "password": payload["password"]}).status_code == 401
    restored = client.patch(f"/api/admin/students/{student_id}/active", headers=administrator,
                            json={"active": True})
    assert restored.status_code == 200 and restored.json()["active"]
    assert client.post("/api/auth/login", json={"username": username,
                                                "password": payload["password"]}).status_code == 200
    db = SessionLocal()
    actions = [log.action for log in db.query(AuditLog).filter_by(user_id=db.query(User).filter_by(username="administrator").one().id).all()]
    assert "student_create" in actions and "student_activation_change" in actions
    db.close()


def test_math_and_cycle():
    assert check_answer("1/2", "2/4")
    assert check_answer("12", "١٢")
    assert check_answer("0.5", "(1+1)/4")
    assert not check_answer("12", "13")
    assert not check_answer("1", "1/0")
    assert not check_answer("1/0", "1/0")
    assert not check_answer("1", "9*9*9*9*9*9*9*9*9*9*9*9")
    assert not check_answer("1", "__import__('os').system('whoami')")
    g = nx.DiGraph([("a", "b"), ("b", "c")])
    assert not validate_edge(g, "c", "a")


def test_administrator_question_formats_and_validation():
    administrator = auth("administrator", "AdminPassword123!")
    student = auth("demo_a", "Demo12345!")
    db = SessionLocal()
    skill_id = db.query(Skill).filter_by(status="published").first().id
    db.close()
    base = {
        "skill_id": skill_id,
        "prompt": "أي إجابة صحيحة للمثال؟",
        "answer": "4",
        "explanation": "الإجابة الصحيحة هي أربعة.",
        "hint": "راجع العملية الحسابية.",
        "purpose": "practice",
        "kind": "multiple_choice",
        "options": ["3", "4", "5"],
    }
    assert client.post("/api/admin/questions", headers=student, json=base).status_code == 403
    invalid = {**base, "answer": "6"}
    assert client.post("/api/admin/questions", headers=administrator, json=invalid).status_code == 422
    created = client.post("/api/admin/questions", headers=administrator, json=base)
    assert created.status_code == 200, created.text
    db = SessionLocal()
    question = db.get(Question, created.json()["id"])
    assert question.kind == "multiple_choice" and question.options == ["3", "4", "5"]
    db.close()
    truth = {**base, "prompt": "هل الجملة الحسابية صحيحة؟", "kind": "true_false", "options": [], "answer": "صحيح"}
    created_truth = client.post("/api/admin/questions", headers=administrator, json=truth)
    assert created_truth.status_code == 200, created_truth.text
    db = SessionLocal()
    assert db.get(Question, created_truth.json()["id"]).options == ["صحيح", "خطأ"]
    db.close()


def test_readiness_scope_excludes_unrelated_history():
    from types import SimpleNamespace

    g = nx.DiGraph()
    for node, grade in (("foundation", 3), ("unrelated", 5), ("target", 9)):
        g.add_node(node, skill=SimpleNamespace(grade=grade, essential=True))
    g.add_edge("foundation", "target")
    assert readiness_skill_ids(g, 9) == {"foundation", "target"}


def test_semester_and_source_defined_branch_scope():
    from types import SimpleNamespace
    from app.models import CurriculumVersion, Assessment, LearningEvent

    g = nx.DiGraph()
    for name, grade, semester, branch in (
        ("foundation", 5, 1, ""), ("branch_a", 11, 2, "fixture A"),
        ("branch_b", 11, 2, "fixture B"), ("first_semester", 11, 1, "fixture A"),
    ):
        g.add_node(name, skill=SimpleNamespace(grade=grade, essential=True),
                   semester=semester, academic_branch=branch)
    g.add_edge("foundation", "branch_a")
    assert readiness_skill_ids(g, 11, 2, "fixture A") == {"foundation", "branch_a"}
    assert readiness_skill_ids(g, 11, 1, "fixture A") == {"first_semester"}

    db = SessionLocal()
    fixture_version = CurriculumVersion(title="Synthetic branch A", grade=11,
                                        semester=2, academic_branch="fixture A", status="published", is_demo=True)
    other_version = CurriculumVersion(title="Synthetic branch B", grade=11,
                                      semester=2, academic_branch="fixture B", status="published", is_demo=True)
    alt_version = CurriculumVersion(title="Synthetic branch A newer edition", grade=11,
                                    semester=2, academic_branch="fixture A", academic_year="9999",
                                    status="published", is_demo=True)
    db.add_all([fixture_version, other_version, alt_version])
    db.flush()
    first_skill = Skill(version_id=fixture_version.id, title="Synthetic A skill", grade=11, status="published")
    other_skill = Skill(version_id=other_version.id, title="Synthetic B skill", grade=11, status="published")
    alt_skill = Skill(version_id=alt_version.id, title="Synthetic A newer skill", grade=11, status="published")
    db.add_all([first_skill, other_skill, alt_skill])
    db.flush()
    first_question = Question(skill_id=first_skill.id, prompt="A?", answer="1", purpose="diagnostic", status="published")
    other_question = Question(skill_id=other_skill.id, prompt="B?", answer="2", purpose="diagnostic", status="published")
    alt_question = Question(skill_id=alt_skill.id, prompt="A new?", answer="3", purpose="diagnostic", status="published")
    db.add_all([first_question, other_question, alt_question])
    db.commit()
    fixture_ids = (fixture_version.id, other_version.id, alt_version.id,
                   first_skill.id, other_skill.id, alt_skill.id,
                   first_question.id, other_question.id, alt_question.id)
    db.close()
    registered = client.post("/api/auth/register", json={"username": "branch_student", "password": "StudentPass123!"})
    assert registered.status_code == 200
    headers = {"Authorization": "Bearer " + registered.json()["token"]}
    invalid = client.put("/api/student/onboarding", headers=headers,
                         json={"grade": 11, "semester": 2, "academic_branch": "unpublished branch",
                               "minutes_daily": 15, "connectivity": "intermittent"})
    assert invalid.status_code == 422
    wrong_edition = client.put("/api/student/onboarding", headers=headers,
                               json={"grade": 11, "semester": 2, "academic_branch": "fixture A",
                                     "curriculum_version_id": fixture_ids[1],
                                     "minutes_daily": 15, "connectivity": "intermittent"})
    assert wrong_edition.status_code == 422
    valid = client.put("/api/student/onboarding", headers=headers,
                       json={"grade": 11, "semester": 2, "academic_branch": "fixture A",
                             "curriculum_version_id": fixture_ids[0],
                             "minutes_daily": 15, "connectivity": "intermittent"})
    assert valid.status_code == 200 and valid.json()["curriculum_version_id"] == fixture_ids[0]
    available = client.get("/api/curriculum/available-grades").json()
    assert any(v["grade"] == 11 and v["semester"] == 2 and v["academic_branch"] == "fixture A"
               for v in available)
    db = SessionLocal()
    picked = next_question(db, registered.json()["user"]["id"], 11, [], semester=2,
                           branch="fixture A", version_id=fixture_ids[0])
    assert picked.id == fixture_ids[6]
    assert [item["skill_id"] for item in recovery_plan(db, registered.json()["user"]["id"], 11, 15,
                                                         semester=2, branch="fixture A",
                                                         version_id=fixture_ids[0])] == [fixture_ids[3]]
    db.close()
    first_assessment = client.post("/api/assessment/start", headers=headers).json()
    assert first_assessment["question"]["id"] == fixture_ids[6]
    changed = client.put("/api/student/onboarding", headers=headers,
                         json={"grade": 11, "semester": 2, "academic_branch": "fixture A",
                               "curriculum_version_id": fixture_ids[2],
                               "minutes_daily": 15, "connectivity": "intermittent"})
    assert changed.status_code == 200
    second_assessment = client.post("/api/assessment/start", headers=headers).json()
    assert second_assessment["id"] != first_assessment["id"]
    assert second_assessment["question"]["id"] == fixture_ids[8]
    old_event = client.post("/api/sync/events", headers=headers, json={"events": [{
        "id": str(uuid4()), "device_id": "fixture-device", "kind": "assessment_answer",
        "payload": {"assessment_id": first_assessment["id"], "question_id": fixture_ids[6],
                    "version_id": fixture_ids[0], "answer": "1", "offline": True},
    }]})
    assert old_event.status_code == 200 and old_event.json()["acknowledgments"][0]["status"] == "acknowledged"
    user_id = registered.json()["user"]["id"]
    db = SessionLocal()
    for model in (LearningEvent, SkillState, Assessment):
        db.query(model).filter_by(user_id=user_id).delete()
    db.delete(db.get(User, user_id))
    db.flush()
    for model, ids in ((Question, fixture_ids[6:]), (Skill, fixture_ids[3:6]),
                       (CurriculumVersion, fixture_ids[:3])):
        for item_id in ids:
            db.delete(db.get(model, item_id))
    db.commit()
    db.close()


def test_distinct_generated_journeys():
    db = SessionLocal()
    a = db.query(User).filter_by(username="demo_a").one()
    b = db.query(User).filter_by(username="demo_b").one()
    pa = recovery_plan(db, a.id, a.grade, a.minutes_daily)
    pb = recovery_plan(db, b.id, b.grade, b.minutes_daily)
    assert pa and pb
    assert [p["skill_id"] for p in pa[:5]] != [p["skill_id"] for p in pb[:5]]
    assert sum(p["minutes"] for p in pa if p["today"]) <= 15
    db.close()


def test_upcoming_lesson_prioritizes_its_prerequisites():
    username = "target_" + uuid4().hex[:10]
    registered = client.post("/api/auth/register", json={"username": username, "password": "StudentPass123!"})
    assert registered.status_code == 200
    headers = {"Authorization": "Bearer " + registered.json()["token"]}
    onboarded = client.put("/api/student/onboarding", headers=headers,
                           json={"grade": 9, "semester": 1, "minutes_daily": 15,
                                 "connectivity": "intermittent"})
    assert onboarded.status_code == 200
    db = SessionLocal()
    network = graph(db)
    target = next(node for node in network if network.nodes[node]["skill"].grade == 9
                  and nx.ancestors(network, node))
    base = {item["skill_id"]: item for item in recovery_plan(db, registered.json()["user"]["id"], 9, 15, 1)}
    db.close()
    wrong = client.put("/api/student/target", headers=headers, json={"skill_id": "outside-grade"})
    assert wrong.status_code == 422
    selected = client.put("/api/student/target", headers=headers, json={"skill_id": target})
    assert selected.status_code == 200 and selected.json()["target_skill_id"] == target
    focused = {item["skill_id"]: item for item in client.get("/api/student/recovery", headers=headers).json()["items"]}
    assert focused[target]["target_relevant"]
    assert focused[target]["priority"] > base[target]["priority"]
    assert any(item["target_relevant"] and item["grade"] < 9 for item in focused.values())


def test_diagnostic_backtracks_to_prerequisite():
    db = SessionLocal()
    student = db.query(User).filter_by(username="demo_b").one()
    target = db.query(Skill).filter_by(title="المعادلات الخطية").one()
    selected = next_question(db, student.id, 9, [], target.id)
    assert selected.skill_id in nx.ancestors(graph(db), target.id)
    db.close()


def test_fresh_student_diagnostic_confirms_repeated_wrong_evidence():
    username = "diagnostic_" + uuid4().hex[:12]
    registered = client.post(
        "/api/auth/register",
        json={"username": username, "password": "StudentPass123!"},
    )
    assert registered.status_code == 200, registered.text
    headers = {"Authorization": "Bearer " + registered.json()["token"]}
    onboarded = client.put(
        "/api/student/onboarding",
        headers=headers,
        json={"grade": 9, "semester": 1, "minutes_daily": 15, "connectivity": "intermittent"},
    )
    assert onboarded.status_code == 200, onboarded.text
    current = client.post("/api/assessment/start", headers=headers, json={}).json()
    asked_skills = []
    asked_ids = []
    for _ in range(current["max_questions"]):
        question = current["question"]
        assert question
        asked_ids.append(question["id"])
        asked_skills.append(question["skill_id"])
        result = client.post(
            "/api/assessment/answer",
            headers=headers,
            json={
                "assessment_id": current["id"],
                "question_id": question["id"],
                "answer": "definitely-wrong",
                "event_id": str(uuid4()),
            },
        )
        assert result.status_code == 200, result.text
        current = {**current, **result.json()}
        if current["complete"]:
            break
    db = SessionLocal()
    student = db.query(User).filter_by(username=username).one()
    states = db.query(SkillState).filter_by(user_id=student.id).all()
    next_session_question = next_question(db, student.id, 9, [])
    db.close()
    assert current["complete"]
    assert len(asked_skills) <= 12
    assert next_session_question and next_session_question.id not in asked_ids
    assert any(status(state) == "recovery" for state in states), (
        f"No gap confirmed after {len(asked_skills)} wrong answers; "
        f"skill exposures: {len(asked_skills) - len(set(asked_skills))} repeats"
    )


def test_mixed_diagnostic_identifies_fraction_gap_without_failing_unknowns():
    username = "mixed_" + uuid4().hex[:12]
    registered = client.post(
        "/api/auth/register",
        json={"username": username, "password": "StudentPass123!"},
    )
    assert registered.status_code == 200, registered.text
    headers = {"Authorization": "Bearer " + registered.json()["token"]}
    assert client.put(
        "/api/student/onboarding",
        headers=headers,
        json={"grade": 9, "semester": 1, "minutes_daily": 15, "connectivity": "intermittent"},
    ).status_code == 200
    current = client.post("/api/assessment/start", headers=headers, json={}).json()
    domains = []
    for _ in range(current["max_questions"]):
        question = current["question"]
        db = SessionLocal()
        stored = db.get(Question, question["id"])
        skill = db.get(Skill, stored.skill_id)
        domains.append(skill.domain)
        answer = "definitely-wrong" if skill.domain == "الكسور" else stored.answer
        db.close()
        result = client.post(
            "/api/assessment/answer",
            headers=headers,
            json={
                "assessment_id": current["id"],
                "question_id": question["id"],
                "answer": answer,
                "event_id": str(uuid4()),
            },
        )
        assert result.status_code == 200, result.text
        current = {**current, **result.json()}
        if current["complete"]:
            break
    db = SessionLocal()
    student = db.query(User).filter_by(username=username).one()
    states = db.query(SkillState).filter_by(user_id=student.id).all()
    skill_domains = {s.id: s.domain for s in db.query(Skill).all()}
    db.close()
    confirmed = {skill_domains[s.skill_id] for s in states if status(s) == "recovery"}
    assert "الكسور" in confirmed, f"domains={domains}; confirmed={confirmed}"
    assert all(skill_domains[s.skill_id] == "الكسور" for s in states if status(s) == "recovery")
    assert len(states) < 22  # The unassessed skills remain unknown, not failed.


def test_offline_diagnostic_pack_reconciles_independent_evidence():
    username = "offline_diag_" + uuid4().hex[:12]
    registration = client.post(
        "/api/auth/register",
        json={"username": username, "password": "StudentPass123!"},
    )
    assert registration.status_code == 200
    headers = {"Authorization": "Bearer " + registration.json()["token"]}
    assert client.put(
        "/api/student/onboarding",
        headers=headers,
        json={"grade": 9, "semester": 1, "minutes_daily": 15, "connectivity": "intermittent"},
    ).status_code == 200
    pack = client.get("/api/offline/assessment-pack", headers=headers).json()
    first = pack["question"]
    variants = [q for q in pack["questions"] if q["skill_id"] == first["skill_id"]]
    assert len(variants) >= 2
    events = [
        {
            "id": str(uuid4()),
            "device_id": "offline-test",
            "kind": "assessment_answer",
            "payload": {
                "assessment_id": pack["assessment_id"],
                "question_id": q["id"],
                "version_id": q["version_id"],
                "answer": "definitely-wrong",
            },
        }
        for q in variants[:2]
    ]
    bad = {**events[0], "id": str(uuid4()), "payload": {**events[0]["payload"], "version_id": "wrong"}}
    assert client.post("/api/sync/events", headers=headers, json={"events": [bad]}).json()["acknowledgments"][0]["status"] == "rejected"
    synced = client.post("/api/sync/events", headers=headers, json={"events": events}).json()
    assert [a["status"] for a in synced["acknowledgments"]] == ["acknowledged", "acknowledged"]
    repeat = client.post("/api/sync/events", headers=headers, json={"events": events}).json()
    assert all(a["result"]["duplicate"] for a in repeat["acknowledgments"])
    db = SessionLocal()
    student = db.query(User).filter_by(username=username).one()
    state = db.query(SkillState).filter_by(user_id=student.id, skill_id=first["skill_id"]).one()
    db.close()
    assert state.evidence == 2 and status(state) == "recovery"


def test_auth_assessment_and_sync_idempotency():
    student = auth("demo_a", "Demo12345!")
    assert client.get("/api/admin/overview", headers=student).status_code == 403
    start = client.post("/api/assessment/start", headers=student, json={}).json()
    assert start["question"]
    db = SessionLocal()
    other_diagnostic = (
        db.query(Question)
        .filter(Question.purpose == "diagnostic", Question.id != start["question"]["id"])
        .first()
    )
    db.close()
    skipped = client.post(
        "/api/assessment/answer",
        headers=student,
        json={
            "assessment_id": start["id"],
            "question_id": other_diagnostic.id,
            "answer": "1",
            "event_id": str(uuid4()),
        },
    )
    assert skipped.status_code == 409
    answer = client.post(
        "/api/assessment/answer",
        headers=student,
        json={
            "assessment_id": start["id"],
            "question_id": start["question"]["id"],
            "answer": "1",
            "event_id": str(uuid4()),
        },
    )
    assert answer.status_code == 200, answer.text
    db = SessionLocal()
    q = db.query(Question).filter_by(purpose="practice").first()
    db.close()
    event = {
        "id": str(uuid4()),
        "device_id": "test-device",
        "kind": "practice_answer",
        "payload": {"question_id": q.id, "answer": q.answer},
    }
    excessive = {**event, "id": str(uuid4()), "payload": {"question_id": q.id, "answer": "7" * 3000}}
    oversized_result = client.post("/api/sync/events", headers=student, json={"events": [excessive]})
    assert oversized_result.status_code == 200
    assert oversized_result.json()["acknowledgments"][0]["status"] == "rejected"
    first = client.post("/api/sync/events", headers=student, json={"events": [event]})
    second = client.post("/api/sync/events", headers=student, json={"events": [event]})
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["acknowledgments"][0]["result"]["duplicate"] is False
    assert first.json()["acknowledgments"][0]["result"]["xp"] == 10
    assert second.json()["acknowledgments"][0]["result"]["duplicate"] is True
    db = SessionLocal()
    temporarily_unpublished = db.get(Question, q.id)
    temporarily_unpublished.status = "draft"
    db.commit()
    delayed_retry = client.post(
        "/api/sync/events", headers=student, json={"events": [event]}
    ).json()["acknowledgments"][0]
    temporarily_unpublished.status = "published"
    db.commit()
    db.close()
    assert delayed_retry["status"] == "acknowledged"
    assert delayed_retry["result"]["duplicate"] is True
    tampered = {**event, "payload": {**event["payload"], "answer": "wrong"}}
    assert client.post(
        "/api/sync/events", headers=student, json={"events": [tampered]}
    ).json()["acknowledgments"][0]["status"] == "rejected"
    other_student = auth("demo_b", "Demo12345!")
    assert client.post(
        "/api/sync/events", headers=other_student, json={"events": [event]}
    ).json()["acknowledgments"][0]["status"] == "rejected"
    another = {**event, "id": str(uuid4())}
    repeated = client.post(
        "/api/sync/events", headers=student, json={"events": [another]}
    ).json()["acknowledgments"][0]["result"]
    assert repeated["xp"] == 0
    db = SessionLocal()
    lesson = db.query(Lesson).filter_by(skill_id=q.skill_id).first()
    db.close()
    completed = {
        "id": str(uuid4()),
        "device_id": "test-device",
        "kind": "lesson_completed",
        "payload": {"lesson_id": lesson.id, "skill_id": q.skill_id},
    }
    completion = client.post(
        "/api/sync/events", headers=student, json={"events": [completed]}
    ).json()["acknowledgments"][0]
    assert completion["status"] == "acknowledged" and completion["result"]["xp"] == 5
    assert client.get("/api/student/dashboard", headers=student).json()["today_minutes_estimate"] >= 5
    assert client.get("/api/student/achievements", headers=student).status_code == 200


def test_document_upload_draft_review():
    import fitz

    administrator = auth("administrator", "AdminPassword123!")
    malformed = client.post(
        "/api/admin/documents", headers=administrator,
        data={"title": "Malformed fixture", "grade": "4", "semester": "1"},
        files={"file": ("broken.pdf", b"%PDF-this-is-not-a-document", "application/pdf")},
    )
    assert malformed.status_code == 400
    pdf = fitz.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "Lesson One\nA short mathematics example")
    pdf.new_page()  # Simulates a page with no extractable text.
    content = pdf.tobytes()
    pdf.close()
    result = client.post(
        "/api/admin/documents",
        headers=administrator,
        data={"title": "Synthetic test fixture", "grade": "4", "semester": "1",
              "academic_year": "2026/2027", "edition": "Synthetic edition",
              "document_type": "worksheet", "notes": "Original test document"},
        files={"file": ("fixture.pdf", content, "application/pdf")},
    )
    assert result.status_code == 200, result.text
    from app.models import CurriculumVersion, Document
    db = SessionLocal()
    uploaded = db.get(Document, result.json()["id"])
    version = db.get(CurriculumVersion, uploaded.version_id)
    assert uploaded.document_type == "worksheet" and uploaded.notes == "Original test document"
    assert version.academic_year == "2026/2027" and version.edition == "Synthetic edition"
    db.close()
    invalid_branch = client.post(
        "/api/admin/documents", headers=administrator,
        data={"title": "Synthetic invalid branch", "grade": "4", "academic_branch": "test branch"},
        files={"file": ("fixture.pdf", content, "application/pdf")},
    )
    assert invalid_branch.status_code == 422
    branch_upload = client.post(
        "/api/admin/documents", headers=administrator,
        data={"title": "Synthetic grade 11 branch", "grade": "11", "semester": "0",
              "academic_branch": "synthetic fixture track"},
        files={"file": ("branch.pdf", content + b"\n%synthetic branch", "application/pdf")},
    )
    assert branch_upload.status_code == 200, branch_upload.text
    db = SessionLocal()
    branch_doc = db.get(Document, branch_upload.json()["id"])
    branch_version = db.get(CurriculumVersion, branch_doc.version_id)
    assert branch_version.semester == 0 and branch_version.academic_branch == "synthetic fixture track"
    db.close()
    doc = client.get(
        "/api/admin/documents/" + result.json()["id"], headers=administrator
    ).json()
    assert doc["status"] == "review"
    assert doc["pages"][0]["number"] == 1
    assert doc["pages"][0]["extraction_method"] == "pdf_text"
    assert doc["pages"][1]["review_required"] is True
    page_image = client.get(
        f"/api/admin/documents/{result.json()['id']}/pages/2/image",
        headers=administrator,
    )
    assert page_image.status_code == 200
    assert page_image.content.startswith(b"\x89PNG")
    assert client.get(
        f"/api/admin/documents/{result.json()['id']}/pages/2/image",
        headers=auth("demo_a", "Demo12345!"),
    ).status_code == 403
    assert (
        client.get("/api/admin/exports/curriculum", headers=administrator).status_code
        == 200
    )
    version_id = client.get("/api/admin/documents", headers=administrator).json()[0][
        "version_id"
    ]
    skill = client.post(
        "/api/admin/skills",
        headers=administrator,
        json={
            "version_id": version_id,
            "grade": 4,
            "title": "Test fraction skill",
            "description": "Synthetic test fixture for fractions",
            "domain": "fractions",
        },
    ).json()
    skill_id = skill["id"]
    assert (
        client.post(
            f"/api/admin/skills/{skill_id}/publish", headers=administrator
        ).status_code
        == 200
    )
    question = client.post(
        "/api/admin/questions",
        headers=administrator,
        json={
            "skill_id": skill_id,
            "prompt": "What is one plus one?",
            "answer": "2",
            "explanation": "One and one make two.",
            "hint": "Count two objects",
            "purpose": "practice",
        },
    ).json()
    assert (
        client.post(
            f"/api/admin/questions/{question['id']}/publish", headers=administrator
        ).status_code
        == 200
    )
    lesson = client.post(
        "/api/admin/lessons",
        headers=administrator,
        json={
            "skill_id": skill_id,
            "title": "Counting two",
            "explanation": "Count the objects carefully.",
            "example": "1 + 1 = 2",
        },
    ).json()
    assert (
        client.post(
            f"/api/admin/lessons/{lesson['id']}/publish", headers=administrator
        ).status_code
        == 200
    )
    student = auth("demo_a", "Demo12345!")
    assert (
        client.get(f"/api/student/lessons/{skill_id}", headers=student).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/admin/curriculum/{version_id}/publish", headers=administrator
        ).status_code
        == 200
    )
    assert (
        client.get(f"/api/student/lessons/{skill_id}", headers=student).status_code
        == 200
    )


def test_curriculum_package_round_trip_and_review_gate():
    import json
    from app.curriculum_package import Package, digest
    from app.models import CurriculumVersion, Relationship

    administrator = auth("administrator", "AdminPassword123!")
    student = auth("demo_a", "Demo12345!")
    assert client.get("/api/admin/exports/curriculum", headers=student).status_code == 403
    exported = client.get("/api/admin/exports/curriculum", headers=administrator)
    assert exported.status_code == 200
    payload = exported.json()
    assert payload["format"] == "relearn-curriculum-4"
    package = Package.model_validate(payload)
    assert package.lessons and package.questions
    assert isinstance(package.documents, list)
    assert all("password" not in key and "student" not in key for key in payload)
    legacy = json.loads(json.dumps(payload))
    legacy["format"] = "relearn-curriculum-3"
    for row in legacy["versions"]:
        row.pop("edition", None)
        row.pop("academic_branch", None)
    for row in legacy["documents"]:
        row.pop("document_type", None)
        row.pop("notes", None)
    legacy["manifest_sha256"] = digest({k: v for k, v in legacy.items() if k != "manifest_sha256"})
    assert Package.model_validate(legacy).format == "relearn-curriculum-3"

    tampered = {**payload, "skills": payload["skills"][:1]}
    bad = client.post(
        "/api/admin/exports/curriculum/import", headers=administrator,
        files={"file": ("bad.json", json.dumps(tampered).encode(), "application/json")},
    )
    assert bad.status_code == 422

    cyclic = json.loads(json.dumps(payload))
    first = cyclic["relationships"][0]
    cyclic["relationships"].append({"source_skill_id": first["target_skill_id"],
                                     "target_skill_id": first["source_skill_id"],
                                     "kind": "required", "evidence": "synthetic invalid cycle"})
    cyclic["manifest_sha256"] = digest({k: v for k, v in cyclic.items() if k != "manifest_sha256"})
    rejected = client.post(
        "/api/admin/exports/curriculum/import", headers=administrator,
        files={"file": ("cycle.json", json.dumps(cyclic).encode(), "application/json")},
    )
    assert rejected.status_code == 422

    result = client.post(
        "/api/admin/exports/curriculum/import", headers=administrator,
        files={"file": ("curriculum.json", exported.content, "application/json")},
    )
    assert result.status_code == 200, result.text
    assert result.json()["skills"] == len(payload["skills"])
    db = SessionLocal()
    # Imported content gets new IDs; every imported version is a draft.
    old_version_ids = {v["id"] for v in payload["versions"]}
    imported_versions = [v for v in db.query(CurriculumVersion).all() if v.id not in old_version_ids]
    assert len(imported_versions) == len(payload["versions"])
    assert all(v.status == "draft" for v in imported_versions)
    imported_ids = {v.id for v in imported_versions}
    assert db.query(Skill).filter(Skill.version_id.in_(imported_ids), Skill.status == "published").count() == 0
    assert db.query(Relationship).filter(Relationship.version_id.in_(imported_ids), Relationship.status == "published").count() == 0
    db.close()
    repeated = client.post(
        "/api/admin/exports/curriculum/import", headers=administrator,
        files={"file": ("curriculum.json", exported.content, "application/json")},
    )
    assert repeated.status_code == 409


def test_ai_curriculum_fixture_keeps_grounded_drafts(monkeypatch):
    """Fixture exercises validation and review; it is not a live AI result."""
    import hashlib
    import json
    import app.ai as ai
    import app.main as main
    from app.models import CurriculumVersion, Document, DocumentPage, Relationship

    text = "جمع الكسور ذات المقامات المتساوية. ثم تبسيط الناتج باستخدام القسمة."
    output = {
        "skills": [
            {"title": "جمع الكسور", "description": "يجمع كسوراً ذات مقام متساوٍ.",
             "domain": "الكسور", "learning_outcome": "يجمع كسرين لهما مقام واحد",
             "source_page": 1, "evidence_quote": "جمع الكسور ذات المقامات المتساوية"},
            {"title": "تبسيط الكسور", "description": "يبسط ناتج الجمع باستخدام القسمة.",
             "domain": "الكسور", "learning_outcome": "يبسط كسراً بعد إجراء الجمع",
             "source_page": 1, "evidence_quote": "تبسيط الناتج باستخدام القسمة"},
            {"title": "مهارة مخترعة", "description": "هذا وصف اختبار غير موجود في الصفحة.",
             "domain": "الكسور", "learning_outcome": "هدف اختبار غير مستند إلى النص",
             "source_page": 1, "evidence_quote": "نص غير موجود في الصفحة"},
        ],
        "relationships": [{"prerequisite_title": "جمع الكسور", "dependent_title": "تبسيط الكسور",
                           "evidence_page": 1, "evidence_quote": "تبسيط الناتج باستخدام القسمة",
                           "rationale": "اختبار استدلال برمجي؛ يتطلب مراجعة مدرس"}],
    }
    monkeypatch.setattr(ai, "generate", lambda *args, **kwargs: json.dumps(output, ensure_ascii=False))
    batch = ai.propose_curriculum([(1, text)], [])
    assert [skill.title for skill in batch.skills] == ["جمع الكسور", "تبسيط الكسور"]

    db = SessionLocal()
    version = CurriculumVersion(title="Synthetic AI fixture", grade=4, semester=1, status="draft", is_demo=True)
    db.add(version)
    db.flush()
    doc = Document(version_id=version.id, title="Synthetic AI fixture", filename="fixture.pdf",
                   sha256=hashlib.sha256(uuid4().bytes).hexdigest(), status="review", page_count=1)
    db.add(doc)
    db.flush()
    db.add(DocumentPage(document_id=doc.id, page_number=1, text=text, confidence=1.0))
    db.commit()
    document_id = doc.id
    db.close()
    monkeypatch.setattr(main, "ai_configured", lambda: True)
    administrator = auth("administrator", "AdminPassword123!")
    response = client.post(f"/api/admin/documents/{document_id}/analyze", headers=administrator)
    assert response.status_code == 200, response.text
    db = SessionLocal()
    extracted = db.query(Skill).filter_by(version_id=version.id).all()
    assert len(extracted) == 2
    assert all(skill.status == "draft" for skill in extracted)
    first = next(skill for skill in extracted if skill.title == "جمع الكسور")
    assert first.learning_outcome == "يجمع كسرين لهما مقام واحد"
    assert first.source_evidence == "جمع الكسور ذات المقامات المتساوية"
    edge = db.query(Relationship).filter_by(source_skill_id=first.id).one()
    assert edge.status == "draft" and "AI inference" in edge.evidence
    assert db.get(Document, document_id).status == "review"
    db.close()


def test_offline_pack_integrity_and_curriculum_version():
    from app.main import content_sha256

    headers = auth("demo_a", "Demo12345!")
    assessment = client.get("/api/offline/assessment-pack", headers=headers)
    assert assessment.status_code == 200
    content = assessment.json()
    manifest = content.pop("manifest")
    assert manifest["content_sha256"] == content_sha256(content)
    db = SessionLocal()
    lesson_rows = db.query(Lesson).filter_by(status="published").all()
    skill_ids = [row.skill_id for row in lesson_rows if db.get(Skill, row.skill_id).grade < 9]
    db.close()
    for skill_id in skill_ids:
        response = client.get(f"/api/offline/packs/{skill_id}", headers=headers)
        if response.status_code != 200:
            continue
        pack = response.json()
        manifest = pack.pop("manifest")
        digest = pack.pop("sha256")
        assert manifest["curriculum_version_id"] == pack["version"]
        assert manifest["content_sha256"] == digest == content_sha256(pack)
        assert client.get(f"/api/offline/packs/{skill_id}/manifest", headers=headers).json() == manifest
        return
    assert False, "Synthetic fixture has no downloadable lesson"


def test_real_arabic_pdf_fixture_and_scanned_review(monkeypatch):
    """Actual PDF extraction, not a mocked OCR engine or official textbook."""
    from app.document_adapter import extract_pages

    monkeypatch.delenv("ENABLE_DOCLING", raising=False)
    monkeypatch.delenv("ENABLE_PADDLE_OCR", raising=False)
    root = Path(__file__).resolve().parents[3] / "curriculum" / "fixtures"
    text_page = extract_pages(str(root / "synthetic-arabic-math.pdf"))[0]
    assert text_page.number == 1 and text_page.method == "pdf_text"
    assert "الدرس" in text_page.text and "جمع الكسور" in text_page.text
    assert "1/4 + 2/4 = 3/4" in text_page.text
    scanned_page = extract_pages(str(root / "synthetic-scanned-arabic-math.pdf"))[0]
    assert scanned_page.number == 1 and scanned_page.review_required
    assert scanned_page.method == "pdf_text" and not scanned_page.text.strip()
    administrator = auth("administrator", "AdminPassword123!")
    uploaded = client.post(
        "/api/admin/documents", headers=administrator,
        data={"title": "Synthetic Arabic math fixture", "grade": "5", "semester": "1",
              "source_url": "https://example.invalid/synthetic-fixture"},
        files={"file": ("synthetic-arabic-math.pdf", (root / "synthetic-arabic-math.pdf").read_bytes(), "application/pdf")},
    )
    assert uploaded.status_code == 200, uploaded.text
    details = client.get(f"/api/admin/documents/{uploaded.json()['id']}", headers=administrator).json()
    assert details["status"] == "review"
    assert "جمع الكسور" in details["pages"][0]["text"]
    assert details["pages"][0]["number"] == 1


def test_independent_mastery_checkpoint_and_lesson_completion():
    username = "mastery_" + uuid4().hex[:12]
    registration = client.post("/api/auth/register", json={"username": username, "password": "StudentPass123!"})
    assert registration.status_code == 200
    headers = {"Authorization": "Bearer " + registration.json()["token"]}
    assert client.put("/api/student/onboarding", headers=headers, json={
        "grade": 9, "semester": 1, "minutes_daily": 15, "connectivity": "intermittent",
    }).status_code == 200
    db = SessionLocal()
    from app.models import CurriculumVersion
    version = db.query(CurriculumVersion).filter_by(is_demo=True, status="published").one()
    skill = db.query(Skill).filter_by(version_id=version.id, title="جمع الكسور المتشابهة").one()
    lesson = db.query(Lesson).filter_by(skill_id=skill.id).one()
    practice = db.query(Question).filter_by(skill_id=skill.id, purpose="practice").all()
    mastery = db.query(Question).filter_by(skill_id=skill.id, purpose="mastery").one()
    db.close()
    premature = client.post("/api/student/practice/answer", headers=headers, json={
        "question_id": mastery.id, "answer": mastery.answer, "event_id": str(uuid4()),
    })
    assert premature.status_code == 409
    for question in practice:
        result = client.post("/api/student/practice/answer", headers=headers, json={
            "question_id": question.id, "answer": question.answer, "event_id": str(uuid4()),
        })
        assert result.status_code == 200, result.text
    db = SessionLocal()
    student = db.query(User).filter_by(username=username).one()
    before = db.query(SkillState).filter_by(user_id=student.id, skill_id=skill.id).one()
    before_mastery, before_evidence = before.mastery, before.evidence
    before_review_due = before.review_due_at
    assert before_review_due is not None
    db.close()
    completion = client.post("/api/sync/events", headers=headers, json={"events": [{
        "id": str(uuid4()), "device_id": "mastery-test", "kind": "lesson_completed",
        "payload": {"lesson_id": lesson.id, "skill_id": skill.id},
    }]}).json()["acknowledgments"][0]
    assert completion["status"] == "acknowledged"
    db = SessionLocal()
    state = db.query(SkillState).filter_by(user_id=student.id, skill_id=skill.id).one()
    assert state.mastery == before_mastery and state.evidence == before_evidence
    db.close()
    event = {"id": str(uuid4()), "device_id": "mastery-test", "kind": "mastery_answer",
             "payload": {"question_id": mastery.id, "answer": mastery.answer, "offline": True}}
    first = client.post("/api/sync/events", headers=headers, json={"events": [event]}).json()["acknowledgments"][0]
    repeat = client.post("/api/sync/events", headers=headers, json={"events": [event]}).json()["acknowledgments"][0]
    assert first["status"] == "acknowledged" and first["result"]["correct"]
    assert repeat["result"]["duplicate"]
    db = SessionLocal()
    state = db.query(SkillState).filter_by(user_id=student.id, skill_id=skill.id).one()
    assert state.evidence == before_evidence + 1 and status(state) == "mastered"
    assert first["result"]["xp"] == 15
    assert state.review_due_at > before_review_due
    state.review_due_at = state.last_practiced - timedelta(days=1)
    db.commit()
    db.close()
    due = client.get("/api/student/reviews", headers=headers).json()["due"]
    assert any(item["skill"]["id"] == skill.id and item["available"] for item in due)
    knowledge = client.get("/api/student/knowledge", headers=headers).json()["skills"]
    assert next(item for item in knowledge if item["id"] == skill.id)["status"] == "mastered"
