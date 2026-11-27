"""Portable educational content, excluding textbook binaries and student data."""

import hashlib
import json
from pydantic import BaseModel, Field, ConfigDict, model_validator
import networkx as nx
from sqlalchemy.orm import Session

from .models import CurriculumVersion, Document, Skill, Relationship, Question, Lesson


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class VersionRow(StrictModel):
    id: str
    title: str = Field(min_length=3, max_length=200)
    grade: int = Field(ge=1, le=11)
    semester: int = Field(ge=0, le=2)
    academic_year: str = Field(max_length=30)
    edition: str = Field(default="", max_length=100)
    academic_branch: str = Field(default="", max_length=100)
    is_demo: bool


class DocumentRow(StrictModel):
    id: str
    version_id: str
    title: str = Field(max_length=200)
    filename: str = Field(max_length=255)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    source_url: str | None = Field(default=None, max_length=500)
    document_type: str = Field(default="textbook", pattern="^(textbook|teacher_guide|framework|outcomes|worksheet|exam|supplement)$")
    notes: str = Field(default="", max_length=2000)
    page_count: int = Field(ge=0, le=500)


class SkillRow(StrictModel):
    id: str
    version_id: str
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(max_length=10000)
    learning_outcome: str = Field(max_length=3000)
    source_evidence: str = Field(max_length=3000)
    generation_method: str = Field(max_length=30)
    grade: int = Field(ge=1, le=11)
    domain: str = Field(max_length=80)
    minutes: int = Field(ge=1, le=180)
    essential: bool
    source_document_id: str | None = None
    source_page: int | None = Field(default=None, ge=1, le=500)


class EdgeRow(StrictModel):
    source_skill_id: str
    target_skill_id: str
    kind: str = Field(pattern="^(required|recommended|related|extension|application)$")
    evidence: str = Field(max_length=3000)


class QuestionRow(StrictModel):
    skill_id: str
    prompt: str = Field(min_length=3, max_length=2000)
    kind: str = Field(max_length=30)
    options: list[str] = Field(max_length=12)
    answer: str = Field(min_length=1, max_length=200)
    explanation: str = Field(max_length=2000)
    hint: str = Field(max_length=1000)
    purpose: str = Field(max_length=30)
    difficulty: int = Field(ge=1, le=5)


class LessonRow(StrictModel):
    skill_id: str
    title: str = Field(min_length=3, max_length=200)
    explanation: str = Field(max_length=10000)
    example: str = Field(max_length=2000)


class Package(StrictModel):
    format: str = Field(pattern="^relearn-curriculum-(3|4)$")
    versions: list[VersionRow] = Field(max_length=100)
    documents: list[DocumentRow] = Field(max_length=1000)
    skills: list[SkillRow] = Field(max_length=10000)
    relationships: list[EdgeRow] = Field(max_length=30000)
    questions: list[QuestionRow] = Field(max_length=50000)
    lessons: list[LessonRow] = Field(max_length=10000)
    manifest_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")

    @model_validator(mode="after")
    def validate_references(self):
        version_ids = [v.id for v in self.versions]
        document_ids = [d.id for d in self.documents]
        skill_ids = [s.id for s in self.skills]
        if len(set(version_ids)) != len(version_ids) or len(set(document_ids)) != len(document_ids) or len(set(skill_ids)) != len(skill_ids):
            raise ValueError("duplicate package identifiers")
        versions, documents, skills = set(version_ids), set(document_ids), set(skill_ids)
        if any(d.version_id not in versions for d in self.documents):
            raise ValueError("document references missing version")
        if any(s.version_id not in versions or (s.source_document_id and s.source_document_id not in documents) for s in self.skills):
            raise ValueError("skill references missing version or document")
        if any(s.source_document_id and s.source_page and s.source_page > next(d.page_count for d in self.documents if d.id == s.source_document_id) for s in self.skills):
            raise ValueError("source page exceeds document length")
        if any(e.source_skill_id not in skills or e.target_skill_id not in skills for e in self.relationships):
            raise ValueError("relationship references missing skill")
        if any(q.skill_id not in skills for q in self.questions) or any(l.skill_id not in skills for l in self.lessons):
            raise ValueError("content references missing skill")
        required = nx.DiGraph((e.source_skill_id, e.target_skill_id) for e in self.relationships if e.kind == "required")
        if not nx.is_directed_acyclic_graph(required):
            raise ValueError("required prerequisite cycle")
        if self.manifest_sha256 != digest(self.model_dump(exclude={"manifest_sha256"}, exclude_unset=True)):
            raise ValueError("package integrity hash mismatch")
        return self


def digest(value: dict) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def export_package(db: Session) -> dict:
    # Export educational data only. Imported rows always become drafts.
    payload = {
        "format": "relearn-curriculum-4",
        "versions": [{k: getattr(v, k) for k in ("id", "title", "grade", "semester", "academic_year", "edition", "academic_branch", "is_demo")} for v in db.query(CurriculumVersion).all()],
        "documents": [{k: getattr(d, k) for k in ("id", "version_id", "title", "filename", "sha256", "source_url", "document_type", "notes", "page_count")} for d in db.query(Document).all()],
        "skills": [{k: getattr(s, k) for k in ("id", "version_id", "title", "description", "learning_outcome", "source_evidence", "generation_method", "grade", "domain", "minutes", "essential", "source_document_id", "source_page")} for s in db.query(Skill).all()],
        "relationships": [{k: getattr(e, k) for k in ("source_skill_id", "target_skill_id", "kind", "evidence")} for e in db.query(Relationship).all()],
        "questions": [{k: getattr(q, k) for k in ("skill_id", "prompt", "kind", "options", "answer", "explanation", "hint", "purpose", "difficulty")} for q in db.query(Question).all()],
        "lessons": [{k: getattr(l, k) for k in ("skill_id", "title", "explanation", "example")} for l in db.query(Lesson).all()],
    }
    payload["manifest_sha256"] = digest(payload)
    return payload


def import_package(db: Session, package: Package) -> dict:
    # All imported content is quarantined as draft, including content published at source.
    versions, documents, skills = {}, {}, {}
    for row in package.versions:
        item = CurriculumVersion(title=row.title, grade=row.grade, semester=row.semester,
                                 academic_year=row.academic_year, edition=row.edition,
                                 academic_branch=row.academic_branch, is_demo=row.is_demo, status="draft")
        db.add(item)
        db.flush()
        versions[row.id] = item.id
    for row in package.documents:
        # Imported metadata preserves the original digest but the PDF binary must be
        # supplied separately. A duplicate digest is represented by a reference row.
        original = db.query(Document).filter_by(sha256=row.sha256).first()
        digest_value = row.sha256 if not original else hashlib.sha256((row.sha256 + versions[row.version_id]).encode()).hexdigest()
        item = Document(version_id=versions[row.version_id], title=row.title,
                        filename=row.filename, sha256=digest_value, source_url=row.source_url,
                        document_type=row.document_type, notes=row.notes,
                        page_count=row.page_count, status="reference_only")
        db.add(item)
        db.flush()
        documents[row.id] = item.id
    for row in package.skills:
        item = Skill(version_id=versions[row.version_id], title=row.title, description=row.description,
                     learning_outcome=row.learning_outcome, source_evidence=row.source_evidence,
                     generation_method=row.generation_method,
                     grade=row.grade, domain=row.domain, minutes=row.minutes, essential=row.essential,
                     status="draft", source_document_id=documents.get(row.source_document_id), source_page=row.source_page)
        db.add(item)
        db.flush()
        skills[row.id] = item.id
    for row in package.relationships:
        db.add(Relationship(version_id=db.get(Skill, skills[row.target_skill_id]).version_id,
                            source_skill_id=skills[row.source_skill_id], target_skill_id=skills[row.target_skill_id],
                            kind=row.kind, evidence=row.evidence, status="draft"))
    for row in package.questions:
        db.add(Question(skill_id=skills[row.skill_id], prompt=row.prompt, kind=row.kind,
                        options=row.options, answer=row.answer, explanation=row.explanation,
                        hint=row.hint, purpose=row.purpose, difficulty=row.difficulty, status="draft"))
    for row in package.lessons:
        db.add(Lesson(skill_id=skills[row.skill_id], title=row.title, explanation=row.explanation,
                      example=row.example, status="draft"))
    db.flush()
    return {"versions": len(versions), "documents": len(documents), "skills": len(skills),
            "relationships": len(package.relationships), "questions": len(package.questions),
            "lessons": len(package.lessons), "status": "draft"}
