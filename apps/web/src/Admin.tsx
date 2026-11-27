import { useEffect, useState } from "react";
import { useMemo } from "react";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import {
  BookOpen,
  Check,
  Download,
  FileText,
  GitBranch,
  Home,
  LogOut,
  Shield,
  UploadCloud,
  Users,
} from "lucide-react";
import { api, getToken, type User } from "./lib/api";
import { Seal } from "./components/Seal";

const links = [
  ["/admin", "نظرة عامة", Home],
  ["/admin/curriculum", "المناهج", BookOpen],
  ["/admin/skills", "المهارات", Check],
  ["/admin/graph", "الخريطة المعرفية", GitBranch],
  ["/admin/questions", "بنك الأسئلة", FileText],
  ["/admin/lessons", "الدروس", BookOpen],
  ["/admin/students", "الطلاب", Users],
  ["/admin/analytics", "التحليلات", GitBranch],
  ["/admin/exports", "التصدير", Download],
] as const;
function Overview() {
  const [data, setData] = useState<{
    students: number;
    documents: number;
    draft_skills: number;
    published_skills: number;
    questions: number;
  } | null>(null);
  useEffect(() => {
    api<typeof data>("/admin/overview")
      .then(setData)
      .catch(() => {});
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">لوحة الإدارة</span>
          <h1>مرحباً بك في ReLearn</h1>
          <p>تابع نشر المحتوى التعليمي وحالة الطلاب من مكان واحد.</p>
        </div>
      </div>
      <div className="admin-stats">
        {[
          ["الطلاب", data?.students],
          ["المستندات", data?.documents],
          ["مهارات بانتظار المراجعة", data?.draft_skills],
          ["مهارات منشورة", data?.published_skills],
          ["الأسئلة", data?.questions],
        ].map(([label, value]) => (
          <div className="report-card" key={label}>
            <span>{label}</span>
            <strong>{value ?? "—"}</strong>
          </div>
        ))}
      </div>
      <div className="admin-callout">
        <Seal
          small
          mood="studying"
          message="كل محتوى جديد يبقى مسودة حتى تراجعه وتنشره."
        />
        <div>
          <h2>أضف منهاج الرياضيات</h2>
          <p>
            ارفع PDF، افحص الصفحات والعناوين المستخرجة، ثم راجع المهارات قبل
            نشرها.
          </p>
          <Link className="button button-light" to="/admin/curriculum">
            افتح مكتبة المناهج ←
          </Link>
        </div>
      </div>
    </>
  );
}
type Document = {
  id: string;
  title: string;
  status: string;
  page_count: number;
  error: string | null;
  version_id: string;
  document_type: string;
  source_url: string | null;
  notes: string;
};
function Curriculum() {
  const [docs, setDocs] = useState<Document[]>([]);
  const [versions, setVersions] = useState<
    { id: string; title: string; grade: number; semester: number; academic_year: string;
      edition: string; academic_branch: string; status: string }[]
  >([]);
  const [title, setTitle] = useState("");
  const [grade, setGrade] = useState(9);
  const [semester, setSemester] = useState(1);
  const [academicYear, setAcademicYear] = useState("");
  const [edition, setEdition] = useState("");
  const [academicBranch, setAcademicBranch] = useState("");
  const [documentType, setDocumentType] = useState("textbook");
  const [notes, setNotes] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Document | null>(null);
  const [pages, setPages] = useState<
    { number: number; text: string; structured_text: string; confidence: number; extraction_method: string; review_required: boolean }[]
  >([]);
  const [pageImage, setPageImage] = useState<{ number: number; url: string } | null>(null);
  useEffect(() => () => { if (pageImage) URL.revokeObjectURL(pageImage.url); }, [pageImage]);
  async function refresh() {
    const [d, v] = await Promise.all([
      api<Document[]>("/admin/documents"),
      api<typeof versions>("/admin/curriculum"),
    ]);
    setDocs(d);
    setVersions(v);
  }
  useEffect(() => {
    refresh().catch(() => {});
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {
      refresh().catch(() => {});
      if (selected) api<{ pages: typeof pages }>(`/admin/documents/${selected.id}`)
        .then(detail => setPages(detail.pages)).catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [selected?.id]);
  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("title", title);
      body.append("grade", String(grade));
      body.append("semester", String(semester));
      body.append("academic_year", academicYear);
      body.append("edition", edition);
      body.append("academic_branch", grade === 11 ? academicBranch : "");
      body.append("document_type", documentType);
      body.append("notes", notes);
      body.append("source_url", url);
      await api("/admin/documents", { method: "POST", body });
      setTitle("");
      setFile(null);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function inspect(doc: Document) {
    setSelected(doc);
    setPageImage(null);
    try {
      const detail = await api<{ pages: typeof pages }>(
        `/admin/documents/${doc.id}`,
      );
      setPages(detail.pages);
    } catch {
      setPages([]);
    }
  }
  async function showPageImage(number: number) {
    if (!selected) return;
    try {
      const response = await fetch(`/api/admin/documents/${selected.id}/pages/${number}/image`, {
        headers: { Authorization: `Bearer ${getToken() || ""}` },
      });
      if (!response.ok) throw new Error("تعذر عرض صورة الصفحة.");
      setPageImage({ number, url: URL.createObjectURL(await response.blob()) });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">مكتبة المناهج</span>
          <h1>المستندات التعليمية</h1>
          <p>
            ارفع ملفات الوزارة التي حصلت عليها. تُحفظ النتائج كمسودات للمراجعة.
          </p>
        </div>
      </div>
      <div className="admin-columns">
        <form className="table-card upload-form" onSubmit={upload}>
          <UploadCloud size={35} />
          <h2>رفع مستند PDF</h2>
          <label>
            عنوان المستند
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>
          <div className="form-row">
            <label>
              الصف
              <select value={grade} onChange={(e) => setGrade(+e.target.value)}>
                {Array.from({ length: 11 }, (_, i) => (
                  <option value={i + 1} key={i}>
                    الصف {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              الفصل
              <select
                value={semester}
                onChange={(e) => setSemester(+e.target.value)}
              >
                <option value={1}>الأول</option>
                <option value={2}>الثاني</option>
                <option value={0}>العام الدراسي كاملاً</option>
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>العام الدراسي
              <input value={academicYear} onChange={e => setAcademicYear(e.target.value)}
                placeholder="مثال: 2026/2027" maxLength={30} />
            </label>
            <label>الطبعة أو الإصدار
              <input value={edition} onChange={e => setEdition(e.target.value)} maxLength={100} />
            </label>
          </div>
          {grade === 11 && <label>الفرع الأكاديمي كما يرد في المستند
            <input value={academicBranch} onChange={e => setAcademicBranch(e.target.value)} maxLength={100}
              placeholder="اكتب اسم الفرع من الوثيقة الرسمية" />
          </label>}
          <label>نوع المستند
            <select value={documentType} onChange={e => setDocumentType(e.target.value)}>
              <option value="textbook">كتاب الطالب</option>
              <option value="teacher_guide">دليل المعلم</option>
              <option value="framework">إطار المنهاج</option>
              <option value="outcomes">مخرجات التعلم</option>
              <option value="worksheet">ورقة عمل</option>
              <option value="exam">مورد امتحاني</option>
              <option value="supplement">مادة مساندة</option>
            </select>
          </label>
          <label>ملاحظات المصدر (اختياري)
            <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} />
          </label>
          <label>
            رابط المصدر الرسمي (اختياري)
            <input
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label className="file-picker">
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
            {file ? file.name : "اختر ملف PDF"}
          </label>
          {error && <div className="error">{error}</div>}
          <button className="button full" disabled={busy}>
            {busy ? "جار الرفع..." : "ارفع وابدأ المعالجة"}
          </button>
          <small>حد الملف 30 ميغابايت و500 صفحة.</small>
        </form>
        <div className="table-card">
          <h2>المناهج والإصدارات</h2>
          {versions.map((v) => (
            <div className="skill-row" key={v.id}>
              <span>
                {v.title}
                <small>الصف {v.grade} · {v.semester === 0 ? "العام كاملاً" : `الفصل ${v.semester}`}
                  {v.academic_year ? ` · ${v.academic_year}` : ""}
                  {v.edition ? ` · ${v.edition}` : ""}
                  {v.academic_branch ? ` · ${v.academic_branch}` : ""}</small>
              </span>
              <span className={`pill ${v.status}`}>
                {v.status === "published" ? "منشور" : "مسودة"}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="table-card">
        <div className="section-title">
          <h2>الملفات المرفوعة</h2>
          <button
            className="button button-ghost button-small"
            onClick={() => refresh()}
          >
            تحديث
          </button>
        </div>
        {docs.length ? (
          docs.map((d) => (
            <button
              className="document-row"
              key={d.id}
              onClick={() => inspect(d)}
            >
              <FileText size={22} />
              <span>
                <strong>{d.title}</strong>
                <small>
                  {d.page_count} صفحات ·{" "}
                  {d.status === "review"
                    ? "جاهز للمراجعة"
                    : d.status === "error"
                      ? "خطأ"
                      : d.status === "processing"
                        ? "جار التحليل"
                        : d.status}
                </small>
              </span>
              <span>عرض ←</span>
            </button>
          ))
        ) : (
          <p className="muted">لا توجد مستندات مرفوعة بعد.</p>
        )}
      </div>
      {selected && (
        <div className="table-card">
          <div className="section-title">
            <h2>صفحات {selected.title}</h2>
            <button
              className="button button-small"
              onClick={async () => {
                try {
                  await api(`/admin/documents/${selected.id}/analyze`, {
                    method: "POST",
                  });
                  setError("بدأ تحليل المستند. ستظهر المقترحات كمسودات بعد انتهاء المعالجة.");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              اقترح مهارات بالذكاء الاصطناعي
            </button>
            <button onClick={() => setSelected(null)}>إغلاق</button>
          </div>
          {selected.error && <div className="error">{selected.error}</div>}
          <p className="muted">نوع المصدر: {selected.document_type} {selected.source_url ? ` · ${selected.source_url}` : ""}</p>
          {selected.notes && <p>{selected.notes}</p>}
          {pages.slice(0, 20).map((p) => (
            <div className="page-extract" key={p.number}>
              <strong>
                الصفحة {p.number} · ثقة الاستخراج{" "}
                {Math.round(p.confidence * 100)}%
              </strong>
              <small>
                {p.extraction_method === "paddle_ocr" ? "تعرف ضوئي عربي" : p.extraction_method === "ocr_failed" ? "تعذر التعرف الضوئي" : p.extraction_method === "ocr_unavailable" ? "محرك OCR غير متاح" : p.extraction_method === "docling_failed" ? "تعذر تحليل Docling؛ استُخدم نص PDF" : p.extraction_method === "docling" ? "تحليل بنية المستند" : "نص PDF"}
                {p.review_required ? " · تحتاج مراجعة الصورة والمعادلات" : ""}
              </small>
              <button className="button button-ghost button-small" onClick={() => showPageImage(p.number)}>
                عرض صورة الصفحة الأصلية
              </button>
              {pageImage?.number === p.number && <img className="source-page-image" src={pageImage.url} alt={`صورة الصفحة ${p.number} من المستند الأصلي`} />}
              <p>
                {p.text ||
                  "لم يُستخرج نص؛ قد تتطلب هذه الصفحة OCR أو مراجعة يدوية."}
              </p>
              {p.structured_text && p.structured_text !== p.text && <details>
                <summary>عرض بنية Docling المستخرجة</summary>
                <pre dir="auto" className="page-extract">{p.structured_text}</pre>
              </details>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
type AdminSkill = {
  id: string;
  title: string;
  description: string;
  learning_outcome: string;
  source_evidence: string;
  generation_method: string;
  domain: string;
  grade: number;
  status: string;
  source_page: number | null;
  version_id: string;
};
function CreateSkill() {
  const [versions, setVersions] = useState<
    { id: string; title: string; grade: number }[]
  >([]);
  const [versionId, setVersionId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState("رياضيات");
  const [message, setMessage] = useState("");
  useEffect(() => {
    api<typeof versions>("/admin/curriculum")
      .then(setVersions)
      .catch(() => {});
  }, []);
  async function create() {
    try {
      const version = versions.find((v) => v.id === versionId);
      await api("/admin/skills", {
        method: "POST",
        body: JSON.stringify({
          version_id: versionId,
          grade: version?.grade,
          title,
          description,
          domain,
        }),
      });
      window.location.reload();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <div className="table-card">
      <h2>إضافة مهارة يدوياً</h2>
      <div className="form-row">
        <label>
          الإصدار
          <select
            value={versionId}
            onChange={(e) => setVersionId(e.target.value)}
          >
            <option value="">اختر إصداراً</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          المجال
          <input value={domain} onChange={(e) => setDomain(e.target.value)} />
        </label>
      </div>
      <label>
        عنوان المهارة
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        وصف المهارة
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {message && <div className="error">{message}</div>}
      <button className="button button-small" onClick={create}>
        حفظ كمسودة
      </button>
    </div>
  );
}
function Skills() {
  const [items, setItems] = useState<AdminSkill[]>([]);
  const [selected, setSelected] = useState<AdminSkill | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [learningOutcome, setLearningOutcome] = useState("");
  const [domain, setDomain] = useState("");
  const [message, setMessage] = useState("");
  async function refresh() {
    setItems(await api<AdminSkill[]>("/admin/skills"));
  }
  useEffect(() => {
    refresh().catch(() => {});
  }, []);
  async function save() {
    if (!selected) return;
    try {
      await api(`/admin/skills/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify({ title, description, domain, learning_outcome: learningOutcome }),
      });
      setMessage("حُفظت التعديلات.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function publish() {
    if (!selected) return;
    try {
      await api(`/admin/skills/${selected.id}/publish`, { method: "POST" });
      setMessage("نُشرت المهارة.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">مراجعة المحتوى</span>
          <h1>المهارات الرياضية</h1>
          <p>
            راجع العناوين المستخرجة وصفحاتها وحوّلها إلى مهارات صحيحة قبل النشر.
          </p>
        </div>
      </div>
      <div className="admin-columns">
        <div className="table-card">
          <h2>قائمة المهارات</h2>
          {items.map((item) => (
            <button
              className="document-row"
              key={item.id}
              onClick={() => {
                setSelected(item);
                setTitle(item.title);
                setDescription(item.description);
                setLearningOutcome(item.learning_outcome);
                setDomain(item.domain);
                setMessage("");
              }}
            >
              <span>
                <strong>{item.title}</strong>
                <small>
                  الصف {item.grade} ·{" "}
                  {item.source_page
                    ? `صفحة ${item.source_page}`
                    : "بيانات توضيحية"}
                </small>
              </span>
              <span className={`pill ${item.status}`}>
                {item.status === "draft" ? "مسودة" : "منشورة"}
              </span>
            </button>
          ))}
        </div>
        <div className="table-card editor-card">
          {selected ? (
            <>
              <h2>تحرير المهارة</h2>
              <label>
                العنوان
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                الوصف وهدف التعلم
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اكتب وصفاً تعليمياً بعد مراجعة المصدر"
                />
              </label>
              <label>
                المجال
                <input
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                />
              </label>
              <label>
                مخرج التعلم
                <textarea rows={3} value={learningOutcome} onChange={e => setLearningOutcome(e.target.value)} />
              </label>
              {selected.generation_method === "ai_draft" && <p className="muted">مقترح بالذكاء الاصطناعي يحتاج مراجعة بشرية.</p>}
              {selected.source_evidence && <blockquote className="page-extract">مقتطف المصدر: {selected.source_evidence}</blockquote>}
              {selected.source_page && (
                <p>الدليل: صفحة {selected.source_page} من المستند.</p>
              )}
              {message && <div className="status-banner">{message}</div>}
              <div className="choice-row">
                <button className="button button-ghost" onClick={save}>
                  حفظ
                </button>
                <button className="button" onClick={publish}>
                  نشر
                </button>
              </div>
            </>
          ) : (
            <p className="muted">اختر مهارة لمراجعتها.</p>
          )}
        </div>
      </div>
    </>
  );
}
function Graph() {
  const [data, setData] = useState<{
    skills: AdminSkill[];
    edges: { id: string; source: string; target: string; status: string; kind: string; evidence: string }[];
  } | null>(null);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [evidence, setEvidence] = useState("");
  const [message, setMessage] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  async function refresh() {
    setData(await api<typeof data>("/admin/graph"));
  }
  useEffect(() => {
    refresh().catch(() => {});
  }, []);
  const nodes: Node[] = useMemo(() => {
    return (data?.skills || []).filter(skill => gradeFilter === "all" || skill.grade === Number(gradeFilter))
      .sort((a, b) => a.grade - b.grade || a.title.localeCompare(b.title, "ar"))
      .map((skill, index) => {
        return { id: skill.id, position: { x: (index % 4) * 205, y: Math.floor(index / 4) * 105 },
          data: { label: `${skill.title} · ${skill.grade}` },
          style: { background: skill.status === "published" ? "#E7F3E9" : "#F5EFFB",
            border: skill.id === source || skill.id === target ? "3px solid #7958AF" : "2px solid #B9A3DC",
            borderRadius: 15, width: 175, padding: 10, fontFamily: "inherit", color: "#30243D" },
        };
      });
  }, [data, gradeFilter, source, target]);
  const visibleIds = useMemo(() => new Set(nodes.map(node => node.id)), [nodes]);
  const edges: Edge[] = useMemo(() => (data?.edges || [])
    .filter(edge => visibleIds.has(edge.source) && visibleIds.has(edge.target))
    .map(edge => ({ id: edge.id, source: edge.source, target: edge.target,
      style: { stroke: edge.status === "published" ? "#66A887" : "#9272C4",
        strokeWidth: 2, strokeDasharray: edge.status === "draft" ? "6 4" : undefined },
      label: edge.status === "draft" ? "مسودة" : undefined,
    })), [data, visibleIds]);
  async function add() {
    try {
      await api("/admin/graph/edges", {
        method: "POST",
        body: JSON.stringify({
          source_skill_id: source,
          target_skill_id: target,
          evidence,
        }),
      });
      setMessage("أضيفت العلاقة كمسودة.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">الترابط الرياضي</span>
          <h1>الخريطة المعرفية</h1>
          <p>
            اتجاه العلاقة: المهارة السابقة ← المهارة التابعة. تُرفض الدورات
            تلقائياً.
          </p>
        </div>
      </div>
      <div className="table-card graph-studio">
        <div className="section-title"><h2>استكشف العلاقات وحدد طرفي علاقة جديدة</h2>
          <label>الصف
            <select value={gradeFilter} onChange={event => setGradeFilter(event.target.value)}>
              <option value="all">كل الصفوف</option>
              {Array.from(new Set(data?.skills.map(skill => skill.grade) || [])).sort((a, b) => a - b)
                .map(grade => <option key={grade} value={grade}>الصف {grade}</option>)}
            </select>
          </label>
        </div>
        <div className="graph-canvas" role="region" aria-label="رسم المهارات والعلاقات">
          <ReactFlow nodes={nodes} edges={edges} fitView minZoom={0.2} maxZoom={1.5}
            onNodeClick={(_, node) => {
              if (!source || target) { setSource(node.id); setTarget(""); }
              else if (node.id !== source) setTarget(node.id);
            }}
            onEdgeClick={(_, edge) => {
              setSource(edge.source); setTarget(edge.target);
              setEvidence(data?.edges.find(row => row.id === edge.id)?.evidence || "");
            }}
            onConnect={connection => { setSource(connection.source || ""); setTarget(connection.target || ""); }}>
            <Background color="#E8DCCB" /><Controls />
          </ReactFlow>
        </div>
        <p className="muted">انقر مهارتين أو اسحب وصلة لتحديد العلاقة؛ أضف دليل المصدر ثم احفظها كمسودة للمراجعة.</p>
      </div>
      <div className="admin-columns">
        <div className="table-card">
          <h2>إضافة علاقة</h2>
          <label>
            المهارة السابقة
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="">اختر مهارة</option>
              {data?.skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            المهارة التابعة
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">اختر مهارة</option>
              {data?.skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            دليل العلاقة
            <textarea
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              rows={3}
            />
          </label>
          {message && <div className="status-banner">{message}</div>}
          <button className="button" onClick={add}>
            إضافة كمسودة
          </button>
        </div>
        <div className="table-card">
          <h2>العلاقات ({data?.edges.length || 0})</h2>
          {data?.edges.slice(0, 50).map((edge) => (
            <div className="skill-row" key={edge.id}>
              <span>
                {data.skills.find((s) => s.id === edge.source)?.title} ←{" "}
                {data.skills.find((s) => s.id === edge.target)?.title}
                <small>{edge.evidence}</small>
              </span>
              <span className={`pill ${edge.status}`}>
                {edge.status === "draft" ? "مسودة" : "منشورة"}
              </span>
              {edge.status === "draft" && (
                <span className="choice-row">
                  <button onClick={async () => {
                    try {
                      await api(`/admin/graph/edges/${edge.id}/publish`, { method: "POST" });
                      await refresh();
                    } catch (error) { setMessage((error as Error).message); }
                  }}>نشر</button>
                  <button onClick={async () => {
                    try {
                      await api(`/admin/graph/edges/${edge.id}`, { method: "DELETE" });
                      await refresh();
                    } catch (error) { setMessage((error as Error).message); }
                  }}>رفض</button>
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
function ContentStudio({ kind }: { kind: "questions" | "lessons" }) {
  const isQuestion = kind === "questions";
  const [skills, setSkills] = useState<AdminSkill[]>([]);
  const [items, setItems] = useState<
    {
      id: string;
      skill_id: string;
      title?: string;
      prompt?: string;
      status: string;
    }[]
  >([]);
  const [skillId, setSkillId] = useState("");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [explanation, setExplanation] = useState("");
  const [hint, setHint] = useState("");
  const [example, setExample] = useState("");
  const [purpose, setPurpose] = useState("practice");
  const [questionKind, setQuestionKind] = useState("text");
  const [questionOptions, setQuestionOptions] = useState("");
  const [message, setMessage] = useState("");
  async function refresh() {
    const [s, i] = await Promise.all([
      api<AdminSkill[]>("/admin/skills"),
      api<typeof items>(`/admin/${kind}`),
    ]);
    setSkills(s);
    setItems(i);
  }
  useEffect(() => {
    refresh().catch(() => {});
  }, [kind]);
  async function create() {
    try {
      const body = isQuestion
        ? { skill_id: skillId, prompt, answer, explanation, hint, purpose,
            kind: questionKind, options: questionKind === "multiple_choice"
              ? questionOptions.split("\n").map(option => option.trim()).filter(Boolean) : [] }
        : { skill_id: skillId, title, explanation, example };
      await api(`/admin/${kind}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setMessage("حُفظ المحتوى كمسودة للمراجعة.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function publish(id: string) {
    try {
      await api(`/admin/${kind}/${id}/publish`, { method: "POST" });
      setMessage("نُشر المحتوى.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">استوديو المحتوى</span>
          <h1>{isQuestion ? "بنك الأسئلة" : "الدروس القصيرة"}</h1>
          <p>
            أنشئ المحتوى وراجعه ثم انشره. لا يظهر للطالب قبل نشر إصدار المنهاج.
          </p>
        </div>
      </div>
      <div className="admin-columns">
        <div className="table-card">
          <h2>{isQuestion ? "سؤال جديد" : "درس جديد"}</h2>
          <label>
            المهارة
            <select
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
            >
              <option value="">اختر مهارة منشورة</option>
              {skills
                .filter((s) => s.status === "published")
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
            </select>
          </label>
          {isQuestion ? (
            <>
              <label>
                نص السؤال
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
              <label>
                صيغة السؤال
                <select value={questionKind} onChange={e => { setQuestionKind(e.target.value); setAnswer(""); }}>
                  <option value="text">إجابة مكتوبة أو عددية</option>
                  <option value="multiple_choice">اختيار من متعدد</option>
                  <option value="true_false">صحيح أو خطأ</option>
                </select>
              </label>
              {questionKind === "multiple_choice" && <label>
                الخيارات · خيار في كل سطر
                <textarea rows={4} value={questionOptions} onChange={e => setQuestionOptions(e.target.value)} />
              </label>}
              <label>
                الإجابة الصحيحة
                {questionKind === "true_false" ? <select value={answer} onChange={e => setAnswer(e.target.value)}>
                  <option value="">اختر الإجابة</option><option value="صحيح">صحيح</option><option value="خطأ">خطأ</option>
                </select> : <input value={answer} onChange={e => setAnswer(e.target.value)}
                  dir={questionKind === "text" ? "ltr" : "auto"} />}
              </label>
              <label>
                نوع النشاط
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                >
                  <option value="practice">تدريب</option>
                  <option value="diagnostic">تشخيص</option>
                  <option value="mastery">تحقق مستقل من الإتقان</option>
                </select>
              </label>
              <label>
                التلميح
                <textarea
                  rows={2}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                عنوان الدرس
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                مثال محلول
                <textarea
                  rows={3}
                  value={example}
                  onChange={(e) => setExample(e.target.value)}
                />
              </label>
            </>
          )}
          <label>
            الشرح
            <textarea
              rows={4}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </label>
          {message && <div className="status-banner">{message}</div>}
          <button className="button" onClick={create}>
            حفظ كمسودة
          </button>
        </div>
        <div className="table-card">
          <h2>المحتوى الموجود</h2>
          {items.map((item) => (
            <div className="skill-row" key={item.id}>
              <span>
                <strong>{item.title || item.prompt}</strong>
                <small>
                  {skills.find((s) => s.id === item.skill_id)?.title}
                </small>
              </span>
              <span className={`pill ${item.status}`}>
                {item.status === "published" ? "منشور" : "مسودة"}
              </span>
              {item.status === "draft" && (
                <button
                  className="button button-small"
                  onClick={() => publish(item.id)}
                >
                  نشر
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
function Students() {
  const [items, setItems] = useState<
    {
      id: string;
      username: string;
      active: boolean;
      grade: number;
      minutes_daily: number;
      evidence: number;
    }[]
  >([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [grade, setGrade] = useState(9);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      api<typeof items>(`/admin/students?search=${encodeURIComponent(search)}&offset=${page * 20}&limit=21`)
        .then(rows => {
          if (!active) return;
          setItems(rows.slice(0, 20));
          setHasMore(rows.length > 20);
        })
        .catch(() => {});
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, page]);
  async function createStudent(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/admin/students", { method: "POST", body: JSON.stringify({ username, password, grade }) });
      setSearch("");
      setPage(0);
      const rows = await api<typeof items>("/admin/students?offset=0&limit=21");
      setItems(rows.slice(0, 20));
      setHasMore(rows.length > 20);
      setUsername("");
      setPassword("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleStudent(studentId: string, active: boolean) {
    try {
      setError("");
      await api(`/admin/students/${studentId}/active`, {
        method: "PATCH", body: JSON.stringify({ active }),
      });
      setItems(rows => rows.map(row => row.id === studentId ? { ...row, active } : row));
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">المتعلمون</span>
          <h1>حسابات الطلاب</h1>
          <p>بيانات محدودة لمتابعة التقدم التعليمي.</p>
        </div>
      </div>
      <form className="table-card" onSubmit={createStudent}>
        <h2>إنشاء حساب طالب</h2>
        <p>اسم مستعار وكلمة مرور مؤقتة تكفيان. أعطِ كلمة المرور للطالب بطريقة خاصة.</p>
        <div className="form-row">
          <label>اسم المستخدم
            <input value={username} onChange={event => setUsername(event.target.value)}
              required minLength={3} maxLength={80} pattern="[A-Za-z0-9_-]+" dir="ltr" autoComplete="off" />
          </label>
          <label>كلمة المرور
            <input type="password" value={password} onChange={event => setPassword(event.target.value)}
              required minLength={8} maxLength={128} dir="ltr" autoComplete="new-password" />
          </label>
          <label>الصف المبدئي
            <select value={grade} onChange={event => setGrade(Number(event.target.value))}>
              {Array.from({ length: 11 }, (_, index) => <option key={index + 1} value={index + 1}>الصف {index + 1}</option>)}
            </select>
          </label>
        </div>
        <button className="button" disabled={busy}>{busy ? "جار الإنشاء..." : "إنشاء حساب"}</button>
        {error && <p role="alert" className="error">{error}</p>}
      </form>
      <div className="table-card">
        <label>بحث عن طالب
          <input value={search} onChange={event => { setSearch(event.target.value); setPage(0); }}
            placeholder="اسم المستخدم" />
        </label>
        {items.map((s) => (
          <div className="skill-row" key={s.id}>
            <strong>{s.username}</strong>
            <span>الصف {s.grade}</span>
            <span>{s.minutes_daily} دقيقة يومياً</span>
            <span>{s.evidence} مهارات لديها أدلة</span>
            <button type="button" className="button button-ghost"
              onClick={() => toggleStudent(s.id, !s.active)}>
              {s.active ? "إيقاف الحساب" : "تفعيل الحساب"}
            </button>
          </div>
        ))}
        <div className="student-pagination">
          <button className="button button-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>السابق</button>
          <span>صفحة {page + 1}</span>
          <button className="button button-ghost" disabled={!hasMore} onClick={() => setPage(page + 1)}>التالي</button>
        </div>
      </div>
    </>
  );
}
function Analytics() {
  const [rows, setRows] = useState<
    {
      skill_id: string;
      title: string;
      grade: number;
      domain: string;
      students_with_gap: number;
    }[]
  >([]);
  useEffect(() => {
    api<typeof rows>("/admin/analytics")
      .then(setRows)
      .catch(() => {});
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">أدلة تعليمية فعلية</span>
          <h1>الفجوات المشتركة</h1>
          <p>
            يظهر هنا عدد الطلاب الذين لديهم أدلة كافية على حاجة المهارة للتعافي.
          </p>
        </div>
      </div>
      <div className="table-card">
        <h2>أولويات محتملة للمراجعة الجماعية</h2>
        {rows.length ? (
          rows.map((row) => (
            <div className="skill-row" key={row.skill_id}>
              <strong>{row.title}</strong>
              <span>
                الصف {row.grade} · {row.domain}
              </span>
              <span className="pill recovery">
                {row.students_with_gap} طلاب
              </span>
            </div>
          ))
        ) : (
          <p className="muted">لا توجد فجوات مؤكدة في البيانات الحالية.</p>
        )}
      </div>
    </>
  );
}
function Exports() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function importFile(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const body = new FormData();
      body.append("file", file);
      const result = await api<{ versions: number; skills: number; status: string }>(
        "/admin/exports/curriculum/import", { method: "POST", body },
      );
      setMessage(`استوردنا ${result.versions} إصداراً و${result.skills} مهارة كمسودات. راجع المحتوى قبل نشره.`);
      setFile(null);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">نقل المحتوى</span>
          <h1>تصدير المنهاج</h1>
          <p>
            يحتوي التصدير على بيانات المحتوى فقط، دون معلومات الطلاب أو ملفات
            PDF.
          </p>
        </div>
      </div>
      <div className="table-card">
        <h2>حزمة JSON</h2>
        <p>الإصدارات، مراجع المستندات، المهارات، العلاقات، الأسئلة والدروس. لا تتضمن ملفات PDF الأصلية أو بيانات الطلاب.</p>
        <button
          className="button"
          onClick={async () => {
            const token = localStorage.getItem("relearn-token");
            const response = await fetch("/api/admin/exports/curriculum", {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!response.ok) { setMessage("تعذر تصدير الحزمة."); return; }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "relearn-curriculum.json";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download size={18} /> تحميل الحزمة
        </button>
      </div>
      <form className="table-card upload-form" onSubmit={importFile}>
        <h2>استيراد حزمة ReLearn</h2>
        <p>تُفحص العلاقات والمراجع وسلامة الحزمة. يُستورد كل المحتوى كمسودة تتطلب مراجعة المسؤول.</p>
        <input type="file" accept=".json,application/json" onChange={e => setFile(e.target.files?.[0] || null)} required />
        <button className="button" disabled={busy || !file}>{busy ? "جار الاستيراد..." : "استيراد الحزمة"}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </>
  );
}
export function Admin({
  user,
  onLogout,
}: {
  user: User;
  onLogout: () => void;
}) {
  const loc = useLocation();
  return (
    <div className="app-shell admin-shell">
      <aside className="sidebar">
        <Link className="brand" to="/admin">
          <img src="/seal.svg" alt="" /> ReLearn
        </Link>
        <div className="sidebar-caption">
          <Shield size={16} /> مساحة الإدارة
        </div>
        <nav>
          {links.map(([path, label, Icon]) => (
            <Link
              key={path}
              to={path}
              className={loc.pathname === path ? "active" : ""}
            >
              <Icon size={20} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-profile">
            <span>{user.username.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.username}</strong>
              <small>مدير المنصة</small>
            </div>
          </div>
          <button onClick={onLogout}>
            <LogOut size={18} /> خروج
          </button>
        </div>
      </aside>
      <div className="main-area">
        <div className="topbar">
          <span className="topbar-label">
            ReLearn <span>✦</span> الإدارة
          </span>
          <span className="demo-chip">منهاج تجريبي غير معتمد</span>
        </div>
        <div className="page-wrap">
          <Routes>
            <Route index element={<Overview />} />
            <Route path="curriculum" element={<Curriculum />} />
            <Route
              path="skills"
              element={
                <>
                  <CreateSkill />
                  <Skills />
                </>
              }
            />
            <Route path="graph" element={<Graph />} />
            <Route
              path="questions"
              element={<ContentStudio kind="questions" />}
            />
            <Route path="lessons" element={<ContentStudio kind="lessons" />} />
            <Route path="students" element={<Students />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="exports" element={<Exports />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
