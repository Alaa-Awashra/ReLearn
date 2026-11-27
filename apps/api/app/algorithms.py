"""Deterministic educational decisions. Heuristic parameters need educator calibration."""

import math
import re
import ast
from fractions import Fraction
import networkx as nx
from sqlalchemy.orm import Session
from .models import Skill, Relationship, SkillState, Question, CurriculumVersion, LearningEvent


def bkt_update(
    prior: float,
    correct: bool,
    learning: bool = False,
    guess: float = 0.2,
    slip: float = 0.1,
    transition: float = 0.08,
) -> float:
    prior = min(0.999, max(0.001, prior))
    numerator = prior * ((1 - slip) if correct else slip)
    denominator = numerator + (1 - prior) * (guess if correct else (1 - guess))
    posterior = numerator / denominator
    return (
        round(posterior + (1 - posterior) * transition, 5)
        if learning
        else round(posterior, 5)
    )


def status(state: SkillState | None) -> str:
    if not state or state.evidence < 2:
        return "unknown"
    if state.mastery < 0.5:
        return "recovery"
    if state.mastery < 0.8:
        return "developing"
    if state.mastery < 0.9:
        return "nearly"
    return "mastered" if state.evidence >= 3 else "nearly"


def graph(db: Session, version_id: str | None = None) -> nx.DiGraph:
    g = nx.DiGraph()
    versions = {v.id: v for v in db.query(CurriculumVersion).all()}
    skills = (
        db.query(Skill)
        .join(CurriculumVersion)
        .filter(Skill.status == "published")
        .all()
    )
    skills = [
        s
        for s in skills
        if versions[s.version_id].status == "published"
        or s.version_id == version_id
    ]
    for skill in skills:
        version = versions[skill.version_id]
        g.add_node(skill.id, skill=skill, semester=version.semester,
                   academic_branch=version.academic_branch)
    edges = (
        db.query(Relationship)
        .filter(Relationship.status == "published", Relationship.kind == "required")
        .all()
    )
    for edge in edges:
        if edge.source_skill_id in g and edge.target_skill_id in g:
            g.add_edge(edge.source_skill_id, edge.target_skill_id)
    return g


def validate_edge(g: nx.DiGraph, source: str, target: str) -> bool:
    if source == target:
        return False
    candidate = g.copy()
    candidate.add_edge(source, target)
    return nx.is_directed_acyclic_graph(candidate)


def entropy(p: float) -> float:
    p = min(0.999999, max(0.000001, p))
    return -(p * math.log2(p) + (1 - p) * math.log2(1 - p))


def target_skill_ids(g: nx.DiGraph, grade: int, semester: int | None = None, branch: str = "",
                     version_id: str | None = None) -> set[str]:
    return {node for node in g if g.nodes[node]["skill"].grade == grade
            and (version_id is None or g.nodes[node]["skill"].version_id == version_id)
            and (semester is None or g.nodes[node].get("semester", semester) in (0, semester))
            and (not g.nodes[node].get("academic_branch") or g.nodes[node].get("academic_branch") == branch)}


def readiness_skill_ids(g: nx.DiGraph, grade: int, semester: int | None = None, branch: str = "",
                        version_id: str | None = None) -> set[str]:
    """Target-grade skills and only their required historical prerequisites."""
    targets = target_skill_ids(g, grade, semester, branch, version_id)
    if not targets:
        if semester is not None:
            return set()
        return {node for node in g if g.nodes[node]["skill"].grade <= grade and g.nodes[node]["skill"].essential}
    relevant = targets.copy()
    for target in targets:
        relevant.update(nx.ancestors(g, target))
    return relevant


def next_question(
    db: Session,
    user_id: str,
    grade: int,
    asked: list[str],
    focus_skill_id: str | None = None,
    semester: int | None = None,
    branch: str = "",
    version_id: str | None = None,
) -> Question | None:
    g = graph(db)
    relevant = readiness_skill_ids(g, grade, semester, branch, version_id)
    states = {
        s.skill_id: s for s in db.query(SkillState).filter_by(user_id=user_id).all()
    }
    questions = (
        db.query(Question)
        .join(Skill)
        .filter(
            Question.status == "published",
            Question.purpose == "diagnostic",
            Skill.grade <= grade,
        )
        .all()
    )
    prior_questions = {
        event.payload.get("question_id")
        for event in db.query(LearningEvent)
        .filter_by(user_id=user_id, kind="assessment_answer")
        .all()
    }
    candidates = [
        q for q in questions
        if q.id not in asked and q.id not in prior_questions and q.skill_id in relevant
    ]
    if not candidates:
        return None
    asked_skills = (
        {q.skill_id for q in db.query(Question).filter(Question.id.in_(asked)).all()}
        if asked
        else set()
    )

    def score(q):
        skill = g.nodes[q.skill_id]["skill"]
        st = states.get(q.skill_id)
        probability = st.mastery if st else 0.25
        descendants = len(nx.descendants(g, q.skill_id) & relevant)
        backtrack = 0
        if focus_skill_id in g and q.skill_id in nx.ancestors(g, focus_skill_id):
            distance = nx.shortest_path_length(g, q.skill_id, focus_skill_id)
            backtrack = 3 / distance
        return (
            entropy(probability) * (1 + min(descendants, 10) / 10)
            + (1 if q.skill_id not in asked_skills else 0)
            + (0.4 if skill.grade >= grade - 2 else 0)
            - (st.evidence * 0.25 if st else 0)
            + backtrack
        )

    return max(candidates, key=score)


def recovery_plan(db: Session, user_id: str, grade: int, minutes: int,
                  semester: int | None = None, branch: str = "",
                  target_skill_id: str | None = None,
                  version_id: str | None = None) -> list[dict]:
    g = graph(db)
    states = {
        s.skill_id: s for s in db.query(SkillState).filter_by(user_id=user_id).all()
    }
    targets = target_skill_ids(g, grade, semester, branch, version_id)
    focus = target_skill_id if target_skill_id in targets else None
    focus_path = (nx.ancestors(g, focus) | {focus}) if focus else set()
    relevant = readiness_skill_ids(g, grade, semester, branch, version_id)
    if not relevant:
        return []
    rows = []
    for node in relevant:
        skill = g.nodes[node]["skill"]
        st = states.get(node)
        state = status(st)
        if state == "mastered":
            continue
        distance = min(
            (
                nx.shortest_path_length(g, node, t)
                for t in targets
                if nx.has_path(g, node, t)
            ),
            default=grade - skill.grade + 1,
        )
        impact = sum(
            1 / (1 + nx.shortest_path_length(g, node, t))
            for t in targets
            if nx.has_path(g, node, t)
        )
        priority = (
            (1 + impact)
            * (1.5 if skill.essential else 1)
            * (1.3 if distance <= 1 else 1)
            / max(5, skill.minutes)
        )
        if focus:
            priority *= 2.5 if node in focus_path else 0.7
        prerequisites = list(g.predecessors(node))
        blocking = [
            p for p in prerequisites if status(states.get(p)) not in ("mastered",)
        ]
        rows.append(
            {
                "skill_id": node,
                "title": skill.title,
                "grade": skill.grade,
                "domain": skill.domain,
                "minutes": skill.minutes,
                "state": state,
                "type": "assessment" if state == "unknown" else "lesson",
                "priority": round(priority, 3),
                "target_relevant": node in focus_path,
                "prerequisites": prerequisites,
                "blocked": bool(blocking),
                "reason": (
                    "هذه المهارة تدعم دروس صفك الحالي"
                    if impact
                    else "مراجعة مهارة أساسية"
                ),
            }
        )
    for row in rows:
        if row["target_relevant"]:
            row["reason"] = "اخترنا هذه المهارة لأنها تساعدك في درسك القادم."
    rows.sort(key=lambda r: (r["blocked"], -r["priority"], r["grade"]))
    # A plan is a ranked journey; the daily budget determines the first study batch.
    spent = 0
    for row in rows:
        row["today"] = not row["blocked"] and spent + row["minutes"] <= minutes
        if row["today"]:
            spent += row["minutes"]
    return rows


def check_answer(expected: str, submitted: str) -> bool:
    table = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
    a = re.sub(r"\s+", "", submitted.translate(table).replace("٫", "."))
    b = re.sub(r"\s+", "", expected.translate(table).replace("٫", "."))
    if a == b and not re.fullmatch(r"[0-9+\-*/().]+", a):
        return True
    if (
        len(a) > 60
        or len(b) > 60
        or "**" in a
        or "**" in b
        or not re.fullmatch(r"[0-9+\-*/().]+", a)
        or not re.fullmatch(r"[0-9+\-*/().]+", b)
    ):
        return False
    try:
        return _safe_arithmetic(a) == _safe_arithmetic(b)
    except (ValueError, SyntaxError, ZeroDivisionError, OverflowError):
        return False


def _safe_arithmetic(expression: str) -> Fraction:
    """Evaluate bounded arithmetic with an AST allowlist; never call eval/parse_expr."""
    tree = ast.parse(expression, mode="eval")
    if sum(1 for _ in ast.walk(tree)) > 32:
        raise ValueError("expression too complex")

    def bounded(value: Fraction) -> Fraction:
        if abs(value.numerator) > 10**12 or value.denominator > 10**12:
            raise ValueError("expression too large")
        return value

    def visit(node: ast.AST, depth: int = 0) -> Fraction:
        if depth > 12:
            raise ValueError("expression too deep")
        if isinstance(node, ast.Expression):
            return visit(node.body, depth + 1)
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return bounded(Fraction(str(node.value)))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            value = visit(node.operand, depth + 1)
            return value if isinstance(node.op, ast.UAdd) else -value
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):
            left, right = visit(node.left, depth + 1), visit(node.right, depth + 1)
            if isinstance(node.op, ast.Add):
                return bounded(left + right)
            if isinstance(node.op, ast.Sub):
                return bounded(left - right)
            if isinstance(node.op, ast.Mult):
                return bounded(left * right)
            if right == 0:
                raise ZeroDivisionError
            return bounded(left / right)
        raise ValueError("unsupported expression")

    return visit(tree)
