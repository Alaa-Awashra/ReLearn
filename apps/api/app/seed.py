"""Synthetic, nonofficial mathematics fixtures for a functional demonstration."""

from argon2 import PasswordHasher
from .db import Base, engine, SessionLocal
from .models import (
    CurriculumVersion,
    Skill,
    Relationship,
    Question,
    Lesson,
    SkillState,
    User,
)

ITEMS = [
    (
        "العد حتى 100",
        1,
        "الأعداد",
        "العد المتسلسل يساعد في فهم قيمة الأعداد",
        [
            "ما العدد بعد 18؟|19",
            "ما العدد قبل 30؟|29",
            "ما العدد بعد 57؟|58",
            "ما العدد قبل 71؟|70",
        ],
    ),
    (
        "جمع عددين",
        2,
        "العمليات",
        "نجمع الوحدات ثم العشرات",
        ["7 + 5 = ؟|12", "14 + 8 = ؟|22", "26 + 13 = ؟|39", "9 + 16 = ؟|25"],
    ),
    (
        "طرح عددين",
        2,
        "العمليات",
        "نطرح جزءاً من الكل",
        ["15 - 6 = ؟|9", "27 - 9 = ؟|18", "40 - 17 = ؟|23", "63 - 28 = ؟|35"],
    ),
    (
        "جدول الضرب",
        3,
        "العمليات",
        "الضرب جمع متكرر",
        ["3 × 4 = ؟|12", "6 × 5 = ؟|30", "7 × 8 = ؟|56", "9 × 4 = ؟|36"],
    ),
    (
        "القسمة الأساسية",
        3,
        "العمليات",
        "القسمة توزيع بالتساوي",
        ["12 ÷ 3 = ؟|4", "24 ÷ 6 = ؟|4", "35 ÷ 5 = ؟|7", "48 ÷ 8 = ؟|6"],
    ),
    (
        "القيمة المكانية",
        3,
        "الأعداد",
        "قيمة الرقم تعتمد على موقعه",
        [
            "قيمة 5 في 352؟|50",
            "قيمة 7 في 741؟|700",
            "قيمة 3 في 836؟|30",
            "قيمة 4 في 405؟|400",
        ],
    ),
    (
        "مقارنة الأعداد",
        4,
        "الأعداد",
        "نقارن من أعلى منزلة",
        [
            "الأكبر: 314 أم 341؟|341",
            "الأصغر: 507 أم 570؟|507",
            "الأكبر: 89 أم 98؟|98",
            "الأصغر: 120 أم 102؟|102",
        ],
    ),
    (
        "عوامل العدد",
        4,
        "العمليات",
        "العامل يقسم العدد دون باق",
        [
            "هل 3 عامل للعدد 18؟|نعم",
            "هل 5 عامل للعدد 22؟|لا",
            "هل 4 عامل للعدد 24؟|نعم",
            "هل 7 عامل للعدد 20؟|لا",
        ],
    ),
    (
        "قراءة الكسور",
        4,
        "الكسور",
        "البسط عدد الأجزاء المختارة والمقام عدد الأجزاء المتساوية",
        [
            "في 3/4 ما البسط؟|3",
            "في 2/5 ما المقام؟|5",
            "في 1/6 ما البسط؟|1",
            "في 5/8 ما المقام؟|8",
        ],
    ),
    (
        "الكسور المتكافئة",
        5,
        "الكسور",
        "نضرب البسط والمقام في العدد نفسه",
        [
            "كسر مكافئ لـ 1/2؟|2/4",
            "كسر مكافئ لـ 2/3؟|4/6",
            "كسر مكافئ لـ 3/4؟|6/8",
            "كسر مكافئ لـ 1/3؟|2/6",
        ],
    ),
    (
        "مقارنة الكسور",
        5,
        "الكسور",
        "نوحد المقامات قبل المقارنة",
        [
            "الأكبر: 1/2 أم 1/4؟|1/2",
            "الأكبر: 3/4 أم 1/4؟|3/4",
            "الأصغر: 2/3 أم 1/3؟|1/3",
            "الأصغر: 1/2 أم 3/4؟|1/2",
        ],
    ),
    (
        "جمع الكسور المتشابهة",
        5,
        "الكسور",
        "نجمع البسطين ونبقي المقام",
        [
            "1/4 + 2/4 = ؟|3/4",
            "2/5 + 1/5 = ؟|3/5",
            "1/6 + 4/6 = ؟|5/6",
            "3/8 + 2/8 = ؟|5/8",
        ],
    ),
    (
        "جمع الكسور المختلفة",
        6,
        "الكسور",
        "نوحد المقامين ثم نجمع",
        [
            "1/2 + 1/4 = ؟|3/4",
            "1/3 + 1/6 = ؟|1/2",
            "1/4 + 1/2 = ؟|3/4",
            "2/3 + 1/6 = ؟|5/6",
        ],
    ),
    (
        "ضرب الكسور",
        6,
        "الكسور",
        "نضرب البسطين والمقامين",
        [
            "1/2 × 1/3 = ؟|1/6",
            "2/3 × 1/2 = ؟|1/3",
            "3/4 × 2/3 = ؟|1/2",
            "1/5 × 3/4 = ؟|3/20",
        ],
    ),
    (
        "الأعداد العشرية",
        6,
        "الأعداد",
        "الجزء بعد الفاصلة يمثل أعشاراً أو أجزاء من مئة",
        [
            "0.5 يساوي أي كسر؟|1/2",
            "0.25 يساوي أي كسر؟|1/4",
            "0.75 يساوي أي كسر؟|3/4",
            "0.2 يساوي أي كسر؟|1/5",
        ],
    ),
    (
        "النسبة",
        7,
        "النسب",
        "النسبة تقارن مقدارين",
        [
            "نسبة 2 إلى 3 تكتب؟|2:3",
            "نسبة 4 إلى 5 تكتب؟|4:5",
            "نسبة 1 إلى 4 تكتب؟|1:4",
            "نسبة 6 إلى 7 تكتب؟|6:7",
        ],
    ),
    (
        "التناسب",
        7,
        "النسب",
        "النسبتان المتكافئتان تكونان تناسباً",
        [
            "إذا 1/2 = 2/س، س = ؟|4",
            "إذا 2/3 = 4/س، س = ؟|6",
            "إذا 1/3 = 3/س، س = ؟|9",
            "إذا 3/4 = 6/س، س = ؟|8",
        ],
    ),
    (
        "التعابير الجبرية",
        7,
        "الجبر",
        "يمثل الحرف عدداً مجهولاً",
        [
            "إذا س=3، فما س+2؟|5",
            "إذا س=4، فما 2×س؟|8",
            "إذا س=6، فما س-1؟|5",
            "إذا س=5، فما 3×س؟|15",
        ],
    ),
    (
        "المعادلات البسيطة",
        8,
        "الجبر",
        "نطبق العملية العكسية لإيجاد المجهول",
        [
            "س + 4 = 9، س = ؟|5",
            "س - 3 = 7، س = ؟|10",
            "2 × س = 12، س = ؟|6",
            "س ÷ 3 = 4، س = ؟|12",
        ],
    ),
    (
        "المعادلات الخطية",
        9,
        "الجبر",
        "نبسط الطرفين ثم نعزل المتغير",
        [
            "2س + 3 = 11، س = ؟|4",
            "3س - 2 = 10، س = ؟|4",
            "4س + 1 = 17، س = ؟|4",
            "5س - 5 = 20، س = ؟|5",
        ],
    ),
    (
        "الكسور الجبرية",
        9,
        "الجبر",
        "نتعامل مع البسط والمقام الجبري مع مراعاة المجال",
        [
            "إذا س=2، فما س/4؟|1/2",
            "إذا س=3، فما س/6؟|1/2",
            "إذا س=4، فما س/8؟|1/2",
            "إذا س=5، فما س/10؟|1/2",
        ],
    ),
    (
        "التطبيقات الخطية",
        9,
        "الجبر",
        "نحوّل المسألة إلى معادلة",
        [
            "ثمن قلمين 6، ثمن قلم واحد؟|3",
            "ثمن 3 دفاتر 12، ثمن دفتر؟|4",
            "ثمن 4 أقلام 20، ثمن قلم؟|5",
            "ثمن 5 دفاتر 15، ثمن دفتر؟|3",
        ],
    ),
]

# Separate, original checkpoint variants; none repeats the two practice prompts.
MASTERY = [
    "ما العدد الذي يلي 84؟|85",
    "38 + 17 = ؟|55",
    "72 - 28 = ؟|44",
    "8 × 6 = ؟|48",
    "54 ÷ 9 = ؟|6",
    "قيمة 6 في 467؟|60",
    "الأكبر: 608 أم 680؟|680",
    "هل 6 عامل للعدد 42؟|نعم",
    "في 7/9 ما المقام؟|9",
    "كسر مكافئ لـ 3/5؟|6/10",
    "الأكبر: 2/5 أم 4/5؟|4/5",
    "2/7 + 3/7 = ؟|5/7",
    "1/3 + 1/2 = ؟|5/6",
    "3/5 × 2/3 = ؟|2/5",
    "0.4 يساوي أي كسر؟|2/5",
    "نسبة 8 إلى 9 تكتب؟|8:9",
    "إذا 4/5 = 8/س، س = ؟|10",
    "إذا س=7، فما 2×س+1؟|15",
    "س + 9 = 14، س = ؟|5",
    "6س - 4 = 20، س = ؟|4",
    "إذا س=6، فما س/12؟|1/2",
    "ثمن 6 أقلام 24، ثمن قلم واحد؟|4",
]


def ensure_demo_mastery_questions(db, version):
    assert len(MASTERY) == len(ITEMS)
    skills = {skill.title: skill for skill in db.query(Skill).filter_by(version_id=version.id).all()}
    for (title, _, _, description, _), entry in zip(ITEMS, MASTERY):
        skill = skills[title]
        if db.query(Question).filter_by(skill_id=skill.id, purpose="mastery").first():
            continue
        prompt, answer = entry.split("|", 1)
        db.add(Question(skill_id=skill.id, prompt=prompt, answer=answer, kind="text",
                        options=[], explanation=f"{description}. الإجابة: {answer}",
                        hint=description, purpose="mastery", status="published"))

EDGES = [
    (0, 1),
    (0, 2),
    (1, 3),
    (2, 3),
    (3, 4),
    (4, 7),
    (7, 8),
    (8, 9),
    (9, 10),
    (9, 11),
    (11, 12),
    (12, 13),
    (10, 15),
    (12, 15),
    (15, 16),
    (3, 17),
    (17, 18),
    (18, 19),
    (13, 20),
    (19, 20),
    (16, 21),
    (19, 21),
]


def seed():
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        existing_demo = db.query(CurriculumVersion).filter_by(is_demo=True, status="published").first()
        if existing_demo:
            ensure_demo_mastery_questions(db, existing_demo)
            db.commit()
            return
        version = CurriculumVersion(
            title="منهاج تجريبي غير معتمد — بيانات توضيحية",
            grade=9,
            semester=1,
            status="published",
            is_demo=True,
        )
        db.add(version)
        db.flush()
        skills = []
        for title, grade, domain, description, examples in ITEMS:
            skill = Skill(
                version_id=version.id,
                title=title,
                grade=grade,
                domain=domain,
                description=description,
                minutes=10,
                status="published",
            )
            db.add(skill)
            db.flush()
            skills.append(skill)
            db.add(
                Lesson(
                    skill_id=skill.id,
                    title=title,
                    explanation=description,
                    example=examples[0].replace("|", " ← "),
                    status="published",
                )
            )
            for index, entry in enumerate(examples):
                prompt, answer = entry.split("|")
                db.add(
                    Question(
                        skill_id=skill.id,
                        prompt=prompt,
                        answer=answer,
                        kind="text",
                        options=[],
                        explanation=f"{description}. الإجابة: {answer}",
                        hint=description,
                        purpose="diagnostic" if index < 2 else "practice",
                        status="published",
                    )
                )
        for source, target in EDGES:
            db.add(
                Relationship(
                    version_id=version.id,
                    source_skill_id=skills[source].id,
                    target_skill_id=skills[target].id,
                    status="published",
                    evidence="علاقة توضيحية في المنهاج التجريبي",
                )
            )
        ph = PasswordHasher()
        for name, minutes, connectivity, strong, weak in [
            ("demo_a", 15, "intermittent", [1, 2, 3, 4, 17], [8, 9, 10, 11, 12, 13]),
            (
                "demo_b",
                30,
                "reliable",
                [8, 9, 10, 11, 12, 13, 15, 16],
                [17, 18, 19, 20],
            ),
            ("demo_c", 10, "offline", [0], [2, 3, 4, 7, 8, 9, 17, 18]),
        ]:
            user = User(
                username=name,
                password_hash=ph.hash("Demo12345!"),
                grade=9,
                curriculum_version_id=version.id,
                minutes_daily=minutes,
                connectivity=connectivity,
                onboarding_done=True,
            )
            db.add(user)
            db.flush()
            for i in strong:
                db.add(
                    SkillState(
                        user_id=user.id,
                        skill_id=skills[i].id,
                        mastery=0.94,
                        evidence=4,
                        correct=4,
                    )
                )
            for i in weak:
                db.add(
                    SkillState(
                        user_id=user.id,
                        skill_id=skills[i].id,
                        mastery=0.22,
                        evidence=4,
                        correct=1,
                    )
                )
        db.flush()
        ensure_demo_mastery_questions(db, version)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
