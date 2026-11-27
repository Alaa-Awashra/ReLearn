import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Background,
  Controls,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  CloudDownload,
  Download,
  Info,
  LockKeyhole,
  Map,
  RefreshCw,
  Sparkles,
  Star,
  Target,
} from "lucide-react";
import {
  api,
  post,
  type Pack,
  type PlanItem,
  type Question,
  type Skill,
  type User,
} from "./lib/api";
import {
  completeLesson,
  downloadPack,
  findPack,
  localDb,
  packCount,
  pendingCount,
  downloadAssessmentPack,
  recordOnlineAssessmentAnswer,
  saveOfflineAssessmentAnswer,
  type AssessmentPack,
  type LocalAssessmentSession,
  rejectedEvents,
  prepareUpcoming,
  saveOfflineAnswer,
  synchronize,
  offlineRecoveryPlan,
} from "./lib/offline";
import { Seal } from "./components/Seal";

export function AnswerField({ question, value, onChange, disabled, placeholder, onSubmit }: {
  question: Question;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder: string;
  onSubmit?: () => void;
}) {
  const options = question.kind === "true_false" ? ["صحيح", "خطأ"] : question.options;
  if ((question.kind === "multiple_choice" || question.kind === "true_false") && options.length) {
    return <div className="answer-options" role="group" aria-label="خيارات الإجابة">
      {options.map(option => <button key={option} type="button" className={`answer-option ${value === option ? "selected" : ""}`}
        aria-pressed={value === option} disabled={disabled} onClick={() => onChange(option)}>{option}</button>)}
    </div>;
  }
  return <input dir="ltr" className="answer-input" value={value} onChange={event => onChange(event.target.value)}
    onKeyDown={event => event.key === "Enter" && !disabled && onSubmit?.()}
    placeholder={placeholder} aria-label="إجابتك" disabled={disabled} />;
}

type Dashboard = {
  xp: number;
  active_days: number;
  mastered: number;
  gaps: number;
  today_minutes_estimate: number;
  unknown: number;
  plan: PlanItem[];
  minutes_daily: number;
  demo: boolean;
};
function TutorPanel({ pack }: { pack: Pack }) {
  const [request, setRequest] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  async function ask() {
    if (!request.trim()) return;
    setBusy(true);
    try {
      if (!navigator.onLine) {
        setAnswer(`${pack.lesson.explanation} مثال: ${pack.lesson.example}`);
      } else {
        const result = await post<{ answer: string }>("/tutor", {
          skill_id: pack.skill.id,
          request,
        });
        setAnswer(result.answer);
      }
    } catch {
      setAnswer(`${pack.lesson.explanation} مثال: ${pack.lesson.example}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="table-card">
      <h2>اسأل سيل عن الدرس</h2>
      <p>
        سأساعدك بتلميح أو شرح إضافي. عند انقطاع الاتصال أستخدم الشرح الذي حمّلته
        مسبقاً.
      </p>
      <div className="form-row">
        <input
          className="answer-input"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder="ما الذي تريد فهمه؟"
          aria-label="سؤالك لسيل"
        />
        <button
          className="button"
          disabled={busy || !request.trim()}
          onClick={ask}
        >
          اسأل سيل
        </button>
      </div>
      {answer && <div className="answer-feedback correct">{answer}</div>}
    </div>
  );
}
export function Journey({
  user,
  update,
  current = false,
}: {
  user: User;
  update: (user: User) => void;
  current?: boolean;
}) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [offline, setOffline] = useState(false);
  const [offlineMinutes, setOfflineMinutes] = useState(0);
  const [targetError, setTargetError] = useState("");
  useEffect(() => {
    let active = true;
    async function restoreOffline() {
      if (!active) return;
      setOffline(true);
      setItems(await offlineRecoveryPlan(user.id, user.minutes_daily));
      const rows = await localDb.lessonProgress.where("account").equals(user.id).toArray();
      const dateInHebron = (value: string) => new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Hebron", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date(value));
      const today = dateInHebron(new Date().toISOString());
      let minutes = 0;
      for (const row of rows) {
        if (dateInHebron(row.completed_at) !== today) continue;
        const pack = await findPack(user.id, row.skill_id);
        if (pack) minutes += pack.skill.minutes;
      }
      if (active) setOfflineMinutes(minutes);
    }
    async function load() {
      try {
        const [dashboard, plan] = await Promise.all([
          api<Dashboard>("/student/dashboard"),
          api<{ items: PlanItem[] }>("/student/recovery"),
        ]);
        if (!active) return;
        setOffline(false);
        setData(dashboard);
        setItems(plan.items);
        await prepareUpcoming(user.id, plan.items, user.minutes_daily);
      } catch {
        await restoreOffline();
      }
    }
    load();
    window.addEventListener("offline", restoreOffline);
    window.addEventListener("online", load);
    return () => {
      active = false;
      window.removeEventListener("offline", restoreOffline);
      window.removeEventListener("online", load);
    };
  }, [user.id, user.minutes_daily]);
  const shown = current
    ? items.filter((i) => i.grade === user.grade)
    : items.filter((i) => i.grade < user.grade);
  const list = shown;
  const currentSkills = items.filter(item => item.grade === user.grade);
  async function selectTarget(skillId: string) {
    try {
      setTargetError("");
      const updated = await api<User>("/student/target", {
        method: "PUT", body: JSON.stringify({ skill_id: skillId || null }),
      });
      await localDb.accounts.put(updated);
      update(updated);
      const plan = await api<{ items: PlanItem[] }>("/student/recovery");
      setItems(plan.items);
      await prepareUpcoming(user.id, plan.items, user.minutes_daily);
    } catch (error) {
      setTargetError((error as Error).message);
    }
  }
  const recommended = list.find(item => !item.blocked && item.state !== "mastered")
    || (current ? items.find(item => item.target_relevant && !item.blocked)
      || items.find(item => !item.blocked) : undefined);
  const todayEstimate = offline ? offlineMinutes : data?.today_minutes_estimate ?? 0;
  return (
    <div className="journey-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <Sparkles size={16} /> {current ? "منهاجي الحالي" : "رحلتي مع سيل"}
          </div>
          <h1>{current ? "نتقدم في دروس صفك" : "كل خطوة تقربك من هدفك"}</h1>
          <p>
            {offline
              ? "أنت الآن تتابع خطة محفوظة على جهازك."
              : "سنتعلم المهارات المهمة واحدة تلو الأخرى، بالسرعة التي تناسبك."}
          </p>
        </div>
        {data?.demo && <span className="demo-chip">منهاج تجريبي غير معتمد</span>}
      </div>
      {current && <div className="target-picker">
        <div>
          <label htmlFor="upcoming-skill">درسي القادم في المدرسة</label>
          <small>سيقدم سيل المهارات الأساسية التي تساعدك في هذا الدرس.</small>
        </div>
        <select id="upcoming-skill" value={currentSkills.some(item => item.skill_id === user.target_skill_id)
          ? user.target_skill_id || "" : ""} disabled={offline} onChange={event => selectTarget(event.target.value)}>
          <option value="">استعداد عام لصفّي</option>
          {currentSkills.map(item => <option key={item.skill_id} value={item.skill_id}>{item.title}</option>)}
        </select>
        {offline && <small>يمكنك تغيير هدف الدرس عند عودة الاتصال.</small>}
        {targetError && <div role="alert">{targetError}</div>}
      </div>}
      <div className="dashboard-grid">
        <div className="greeting-card">
          <Seal
            mood="returning"
            small
            message={`أهلاً ${user.username}! لنكمل من حيث توقفنا.`}
          />
          <div className="greeting-text">
            <span>خطوتك التالية</span>
            <h2>{recommended?.title || "ابدأ بتقييم مهاراتك"}</h2>
            <p>{recommended?.reason || "اختبار قصير يساعدنا على تحديد رحلتك."}</p>
            <Link
              className="button button-light"
              to={
                recommended
                  ? recommended.type === "assessment"
                    ? "/assessment"
                    : `/lesson/${recommended.skill_id}`
                  : offline ? "/downloads" : "/assessment"
              }
            >
              تابع التعلم <ArrowLeft size={18} />
            </Link>
          </div>
        </div>
        <div className="stats-card">
          <div>
            <span className="stat-icon gold">
              <Star size={22} />
            </span>
            <strong>{data?.xp ?? "—"}</strong>
            <small>نقاط الخبرة</small>
          </div>
          <div>
            <span className="stat-icon green">
              <Check size={22} />
            </span>
            <strong>{data?.mastered ?? "—"}</strong>
            <small>مهارات أتقنتها</small>
          </div>
          <div>
            <span className="stat-icon purple">
              <Clock size={22} />
            </span>
            <strong>{user.minutes_daily}</strong>
            <small>دقيقة يومياً</small>
          </div>
        </div>
      </div>
      <div className="journey-layout">
        <section className="path-card">
          <div className="section-title">
            <div>
              <span className="eyebrow">المسار الشخصي</span>
              <h2>{current ? "دروس صفي" : "مسار التعافي"}</h2>
            </div>
            <span>{list.length} مهارات</span>
          </div>
          {list.length ? (
            <div className="journey-path">
              {list.slice(0, 15).map((item, index) => (
                <div
                  className={`path-row ${index % 2 ? "offset" : ""}`}
                  key={item.skill_id}
                >
                  <div className="path-line" />
                  <Link
                    to={
                      item.type === "assessment"
                        ? "/assessment"
                        : `/lesson/${item.skill_id}`
                    }
                    onClick={(e) => {
                      if (item.blocked) e.preventDefault();
                    }}
                    tabIndex={item.blocked ? -1 : 0}
                    aria-disabled={item.blocked}
                    className={`path-node ${item.type === "assessment" ? "node-assess" : ""} ${item.blocked ? "node-locked" : ""} ${item.state === "mastered" ? "node-complete" : ""} ${index === 0 ? "node-current" : ""}`}
                    aria-label={`${item.title}: ${item.state === "mastered" ? "مكتملة" : item.state === "unknown" ? "بحاجة لتقييم" : "درس"}`}
                  >
                    {item.blocked ? (
                      <LockKeyhole size={24} />
                    ) : item.state === "mastered" ? (
                      <Check size={28} />
                    ) : item.type === "assessment" ? (
                      <Target size={28} />
                    ) : (
                      <BookOpen size={28} />
                    )}
                  </Link>
                  <div className="path-label">
                    <strong>{item.title}</strong>
                    <small>
                      الصف {item.grade} · {item.minutes} دقائق{" "}
                      {item.today ? "· مناسب لليوم" : ""}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">
              <Seal
                small
                mood="thinking"
                message="ابدأ التقييم لنرسم رحلتك التعليمية."
              />
              <Link className="button" to="/assessment">
                ابدأ التقييم
              </Link>
            </div>
          )}
        </section>
        <aside className="journey-aside">
          <div className="aside-card">
            <span className="aside-icon">
              <Target />
            </span>
            <h3>هدفك اليوم</h3>
            <p>{user.minutes_daily} دقيقة من التعلم الهادئ. كل محاولة تقدم!</p>
            <div className="progress">
              <span style={{ width: `${Math.min(100, Math.round(todayEstimate / user.minutes_daily * 100))}%` }} />
            </div>
            <small>{todayEstimate} من {user.minutes_daily} دقائق تقديرية من الدروس المكتملة اليوم</small>
          </div>
          <div className="aside-card lavender">
            <span className="aside-icon">
              <CloudDownload />
            </span>
            <h3>سيل يحضّر دروسك</h3>
            <p>
              نجهّز الدروس القادمة عندما يتوفر الاتصال لتستطيع متابعتها دون
              إنترنت.
            </p>
            <Link to="/downloads">إدارة التحميلات ←</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function AssessmentPage({ user }: { user: User }) {
  const [session, setSession] = useState<{
    id: string;
    count: number;
    max_questions: number;
    question: Question | null;
    complete?: boolean;
  } | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [offlineAssessment, setOfflineAssessment] = useState(false);
  const nav = useNavigate();
  const localView = (pack: AssessmentPack, current: LocalAssessmentSession) => ({
    id: current.assessment_id,
    count: current.asked.length,
    max_questions: pack.max_questions,
    question: pack.questions.find((q) => q.id === current.question_id) || null,
    complete: current.complete,
  });
  useEffect(() => {
    async function restore() {
      const [pack, current] = await Promise.all([
        localDb.assessmentPacks.get(user.id),
        localDb.assessmentSessions.get(user.id),
      ]);
      if (pack && current) {
        setOfflineAssessment(true);
        setSession(localView(pack, current));
      } else setError("لا توجد حزمة تقييم محملة. افتح التقييم مرة واحدة أثناء الاتصال.");
    }
    if (!navigator.onLine) {
      restore();
      return;
    }
    downloadAssessmentPack(user.id)
      .then(async ({ pack, session: current }) => {
        const pending = await localDb.events.where("account").equals(user.id)
          .filter((e) => e.kind === "assessment_answer" && e.status === "pending").count();
        setOfflineAssessment(pending > 0);
        setSession(localView(pack, current));
      })
      .catch(restore);
  }, [user.id]);
  async function submit() {
    if (!session?.question || !answer.trim()) return;
    setBusy(true);
    try {
      if (offlineAssessment || !navigator.onLine) {
        const local = await saveOfflineAssessmentAnswer(user.id, answer);
        setSession(localView(local.pack, local.session));
        setAnswer("");
        setFeedback("تم حفظ إجابتك على جهازك. سنزامنها عند عودة الاتصال.");
        return;
      }
      const result = await post<{
        count: number;
        complete: boolean;
        question: Question | null;
        mastery: number;
      }>("/assessment/answer", {
        assessment_id: session.id,
        question_id: session.question.id,
        answer,
        event_id: crypto.randomUUID(),
      });
      await recordOnlineAssessmentAnswer(user.id, session.question.id, session.question.skill_id, result.mastery, result.question?.id || null);
      setSession({ ...session, ...result });
      setAnswer("");
      setFeedback("إجابة محفوظة. نختار السؤال التالي بناءً على تقدمك.");
    } catch (e) {
      try {
        await api("/health");
        setError((e as Error).message);
      } catch {
        try {
          const local = await saveOfflineAssessmentAnswer(user.id, answer);
          setOfflineAssessment(true);
          setSession(localView(local.pack, local.session));
          setAnswer("");
          setFeedback("تم حفظ إجابتك على جهازك. سنزامنها عند عودة الاتصال.");
        } catch (localError) {
          setError((localError as Error).message);
        }
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="activity-page">
      <div className="activity-top">
        <Link to="/journey">حفظ وخروج</Link>
        <div className="progress">
          <span
            style={{
              width: `${session ? (session.count / session.max_questions) * 100 : 0}%`,
            }}
          />
        </div>
        <span>
          {session?.count || 0} / {session?.max_questions || 12}
        </span>
      </div>
      {session?.question ? (
        <>
          <Seal
            small
            mood="thinking"
            message="خذ وقتك، هذا التقييم يساعدني على اختيار أفضل طريق لك."
          />
          <div className="question-card">
            <span className="eyebrow">سؤال تشخيصي · الصف {user.grade}{offlineAssessment ? " · محفوظ دون اتصال" : ""}</span>
            <h1 dir={/^[\d٠-٩]/.test(session.question.prompt) ? "ltr" : "auto"}>{session.question.prompt}</h1>
            <AnswerField question={session.question} value={answer} onChange={setAnswer}
              onSubmit={submit} placeholder="اكتب الإجابة هنا" />
            <p className="hint-text">
              لا يظهر الحل أثناء التقييم حتى نتعرف إلى مهاراتك بدقة.
            </p>
            {feedback && <p className="success-message">{feedback}</p>}
            {error && <p className="error">{error}</p>}
            <button
              disabled={!answer.trim() || busy}
              className="button full"
              onClick={submit}
            >
              تحقق من الإجابة
            </button>
          </div>
        </>
      ) : session ? (
        <div className="completion">
          <Seal mood="proud" />
          <h1>أحسنت! اكتمل التقييم</h1>
          <p>
            المهارات التي لم نختبرها بعد ستبقى «غير معروفة» إلى أن نحصل على أدلة
            كافية.
          </p>
          <button className="button" onClick={() => nav("/progress")}>
            اعرض تقريرك ←
          </button>
        </div>
      ) : (
        <div className="loading">{error || "نجهز أسئلتك..."}</div>
      )}
    </div>
  );
}

export function LessonPage({ user }: { user: User }) {
  const { skillId } = useParams();
  const [pack, setPack] = useState<Pack | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    explanation: string;
    mastery: number;
    evidence: number;
    provisional_xp: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  useEffect(() => {
    if (!skillId) return;
    const id = skillId;
    let active = true;
    async function load() {
      try {
        const cached = await findPack(user.id, id);
        if (cached && active) setPack(cached);
        if (navigator.onLine) {
          const fresh = await downloadPack(user.id, id);
          if (active) setPack(fresh);
        }
        const loaded = await findPack(user.id, id);
        const saved = await localDb.answers
          .where("account")
          .equals(user.id)
          .filter(
            (a) =>
              loaded?.questions.some((q) => q.id === a.question_id) ?? false,
          )
          .count();
        if (active && saved)
          setIndex(Math.min(saved, loaded?.questions.length ?? 0));
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [skillId, user.id]);
  const question = pack?.questions[index];
  async function submit() {
    if (!pack || !question || !answer.trim()) return;
    setBusy(true);
    try {
      const result = await saveOfflineAnswer(
        user.id,
        pack,
        question.id,
        answer,
      );
      setFeedback(result);
      if (navigator.onLine) synchronize(user.id).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function next() {
    setAnswer("");
    setFeedback(null);
    if (pack && index + 1 >= pack.questions.length) {
      await completeLesson(user.id, pack);
      if (navigator.onLine) synchronize(user.id).catch(() => {});
      setIndex(pack.questions.length);
      return;
    }
    setIndex(index + 1);
  }
  return (
    <div className="activity-page lesson-page">
      <div className="activity-top">
        <Link to="/journey">حفظ وخروج</Link>
        <div className="progress">
          <span
            style={{
              width: `${pack ? (index / pack.questions.length) * 100 : 0}%`,
            }}
          />
        </div>
        <span>{pack ? `${index + 1} / ${pack.questions.length}` : "..."}</span>
      </div>
      {pack ? (
        <>
          <div className="lesson-intro">
            <Seal
              small
              mood={
                feedback ? (feedback.correct ? "correct" : "incorrect") : "studying"
              }
              message={
                feedback
                  ? feedback.correct
                    ? "أحسنت! كنت أعرف أنك تستطيع!"
                    : "لا بأس، الأخطاء جزء من التعلّم. جرب مرة أخرى في السؤال التالي."
                  : "هيا نتعلم مهارة جديدة معاً."
              }
            />
            <span className="eyebrow">
              الصف {pack.skill.grade} · {pack.skill.domain}
            </span>
            <h1>{pack.lesson.title}</h1>
            <p>{pack.lesson.explanation}</p>
            <div className="example">
              <strong>مثال محلول</strong>
              <span dir={/^[\d٠-٩]/.test(pack.lesson.example) ? "ltr" : "auto"}>{pack.lesson.example}</span>
            </div>
            <TutorPanel pack={pack} />
          </div>
          {question ? (
            <div className="question-card">
              <span className="eyebrow">{question.purpose === "mastery" ? "تحقق من الإتقان · سؤال جديد" : "تدرب معي"}</span>
              <h2 dir={/^[\d٠-٩]/.test(question.prompt) ? "ltr" : "auto"}>{question.prompt}</h2>
              <AnswerField question={question} value={answer} onChange={setAnswer} onSubmit={submit}
                placeholder="اكتب إجابتك" disabled={!!feedback} />
              {!feedback && question.purpose !== "mastery" && (
                <div className="hint-text">تلميح: {question.hint}</div>
              )}
              {feedback && (
                <div
                  className={`answer-feedback ${feedback.correct ? "correct" : "incorrect"}`}
                >
                  <strong>
                    {feedback.correct ? "إجابة صحيحة!" : "محاولة جيدة"}
                  </strong>
                  <p>{feedback.explanation}</p>
                  <p>تقدير محلي مؤقت للإتقان: {Math.round(feedback.mastery * 100)}% · {feedback.evidence} أدلة
                    {feedback.provisional_xp > 0 ? ` · ${feedback.provisional_xp} نقطة بانتظار التحقق` : ""}
                  </p>
                  {question.purpose === "mastery" && <p>{feedback.correct
                    ? "سجّلنا دليلاً جديداً على إتقانك. سيُحدّث سيل مسارك بعد المزامنة."
                    : `لنجرّب طريقة أخرى: ${question.hint} يمكنك مراجعة المثال ثم العودة لاحقاً.`}</p>}
                </div>
              )}
              {error && <div className="error">{error}</div>}
              {feedback ? (
                <button className="button full" onClick={next}>
                  {index + 1 === pack.questions.length
                    ? "أنهِ الدرس"
                    : "السؤال التالي"}{" "}
                  ←
                </button>
              ) : (
                <button
                  className="button full"
                  disabled={busy || !answer.trim()}
                  onClick={submit}
                >
                  تحقق من الإجابة
                </button>
              )}
            </div>
          ) : (
            <div className="completion">
              <Seal mood="milestone" />
              <h2>أنهيت الدرس!</h2>
              <button className="button" onClick={() => nav("/journey")}>
                العودة لرحلتي
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="empty">
          <Seal small mood="offline" />
          <p>{error || "جار تحميل الدرس..."}</p>
          <Link className="button button-ghost" to="/downloads">
            انتقل إلى التحميلات
          </Link>
        </div>
      )}
    </div>
  );
}

export function KnowledgePage({ user }: { user: User }) {
  const [data, setData] = useState<{
    skills: Skill[];
    edges: { source: string; target: string }[];
  } | null>(null);
  const [selected, setSelected] = useState<Skill | null>(null);
  useEffect(() => {
    api<typeof data>("/student/knowledge")
      .then(setData)
      .catch(() => {});
  }, [user.id]);
  const nodes: Node[] = useMemo(
    () =>
      data?.skills
        .slice(0, 22)
        .map((s, i) => ({
          id: s.id,
          position: { x: (i % 4) * 210, y: Math.floor(i / 4) * 140 },
          data: {
            label: `${s.title} · ${s.status === "mastered" ? "✓" : s.status === "unknown" ? "؟" : "◌"}`,
          },
          style: {
            background:
              s.status === "mastered"
                ? "#E7F3E9"
                : s.status === "recovery"
                  ? "#FBE9E8"
                  : "#F5EFFB",
            border: "2px solid #B9A3DC",
            borderRadius: 18,
            fontFamily: "inherit",
            padding: 10,
            width: 170,
          },
        })) || [],
    [data],
  );
  const edges: Edge[] = useMemo(
    () =>
      data?.edges
        .filter(
          (e) =>
            nodes.some((n) => n.id === e.source) &&
            nodes.some((n) => n.id === e.target),
        )
        .map((e, i) => ({
          id: String(i),
          ...e,
          animated: false,
          style: { stroke: "#B9A3DC" },
        })) || [],
    [data, nodes],
  );
  return (
    <div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">خريطة المعرفة</span>
          <h1>كل مهارة تبني ما بعدها</h1>
          <p>اضغط على مهارة لرؤية حالتها وصلتها برحلتك.</p>
        </div>
      </div>
      <div className="map-layout">
        <div className="map-canvas">
          {data ? (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              onNodeClick={(_, node) =>
                setSelected(data.skills.find((s) => s.id === node.id) || null)
              }
            >
              <Background color="#e8dccb" />
              <Controls />
            </ReactFlow>
          ) : (
            <div className="loading">جار تحميل الخريطة...</div>
          )}
        </div>
        <aside className="map-detail">
          {selected ? (
            <>
              <span className="eyebrow">
                الصف {selected.grade} · {selected.domain}
              </span>
              <h2>{selected.title}</h2>
              <p>{selected.description}</p>
              <div className="skill-state">
                الحالة:{" "}
                {selected.status === "unknown"
                  ? "غير معروفة"
                  : selected.status === "mastered"
                    ? "متقنة"
                    : selected.status === "recovery"
                      ? "تحتاج تعافياً"
                      : "قيد التطور"}
              </div>
              <p>
                الأدلة: {selected.evidence} · تقدير الإتقان:{" "}
                {selected.mastery === null
                  ? "غير متاح"
                  : `${Math.round(selected.mastery * 100)}%`}
              </p>
              <Link className="button full" to={`/lesson/${selected.id}`}>
                افتح الدرس
              </Link>
            </>
          ) : (
            <>
              <Map size={38} />
              <h3>اختر مهارة</h3>
              <p>ستظهر هنا تفاصيل المهارة وأدلتك التعليمية.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

export function ProgressPage({ user }: { user: User }) {
  const [reviews, setReviews] = useState<{
    due: { skill: Skill; due_at: string; available: boolean }[];
    upcoming: { skill: Skill; due_at: string; available: boolean }[];
  } | null>(null);
  const [data, setData] = useState<{
    coverage: number;
    readiness: number | null;
    assessed: number;
    total: number;
    skills: Skill[];
  } | null>(null);
  useEffect(() => {
    api<typeof data>("/student/readiness")
      .then(setData)
      .catch(() => {});
    api<typeof reviews>("/student/reviews")
      .then(setReviews)
      .catch(() => {});
  }, [user.id]);
  return (
    <div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">جواز المعرفة</span>
          <h1>تقدمك الحقيقي، خطوة بخطوة</h1>
          <p>هذا التقرير تعليمي تجريبي، ولا يمثل قراراً مدرسياً رسمياً.</p>
        </div>
        <button
          className="button button-ghost"
          onClick={() => {
            if (!data) return;
            const blob = new Blob(
              [
                JSON.stringify(
                  { user: user.username, grade: user.grade, ...data },
                  null,
                  2,
                ),
              ],
              { type: "application/json" },
            );
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "relearn-passport.json";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          تحميل التقرير
        </button>
      </div>
      <div className="report-grid">
        <div className="report-card">
          <span>تغطية التقييم</span>
          <strong>{data ? Math.round(data.coverage * 100) : "—"}%</strong>
          <p>
            {data?.assessed || 0} من {data?.total || 0} مهارة لديها أدلة كافية
          </p>
        </div>
        <div className="report-card">
          <span>تقدير الاستعداد</span>
          <strong>
            {data?.readiness === null
              ? "غير محدد"
              : data
                ? `${Math.round(data.readiness * 100)}%`
                : "—"}
          </strong>
          <p>محسوب من المهارات المقيمة فقط، وليس من المهارات غير المعروفة.</p>
        </div>
        <div className="report-card">
          <span>مهارات تحتاج تعافياً</span>
          <strong>
            {data?.skills.filter((s) => s.status === "recovery").length ?? "—"}
          </strong>
          <p>سنرتبها حسب أثرها على تعلمك الحالي.</p>
        </div>
      </div>
      <div className="table-card review-card">
        <h2>مراجعات سيل</h2>
        <p>موعد المراجعة تذكير قصير؛ لا تتغير درجة إتقانك بسبب الغياب.</p>
        {reviews ? reviews.due.length ? reviews.due.map(item =>
          <div className="skill-row" key={item.skill.id}>
            <span><strong>{item.skill.title}</strong><small>حان وقت مراجعة هذه المهارة</small></span>
            <Link className="button button-ghost" to={item.available ? `/lesson/${item.skill.id}` : "/journey"}>
              {item.available ? "ابدأ المراجعة" : "راجع المهارات الأساسية"}
            </Link>
          </div>) : <p>لا توجد مراجعات مستحقة الآن.</p>
          : <p>تظهر مواعيد المراجعة عند الاتصال بالخادم.</p>}
        {reviews && reviews.upcoming.length > 0 && <small>
          المراجعة القادمة: {reviews.upcoming[0].skill.title} · {new Date(reviews.upcoming[0].due_at).toLocaleDateString("ar-PS")}
        </small>}
      </div>
      <div className="table-card">
        <h2>تفاصيل المهارات</h2>
        {data?.skills.map((s) => (
          <div className="skill-row" key={s.id}>
            <span>
              {s.title}
              <small>
                الصف {s.grade} · {s.domain}
              </small>
            </span>
            <span className={`pill ${s.status}`}>
              {s.status === "mastered"
                ? "متقنة"
                : s.status === "unknown"
                  ? "غير معروفة"
                  : s.status === "recovery"
                    ? "تحتاج تعافياً"
                    : "قيد التطور"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DownloadsPage({ user }: { user: User }) {
  const [items, setItems] = useState<PlanItem[]>([]);
  const [count, setCount] = useState(0);
  const [pending, setPending] = useState(0);
  const [rejected, setRejected] = useState<{ id: string; reason?: string }[]>([]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  async function refresh() {
    setCount(await packCount(user.id));
    setPending(await pendingCount(user.id));
    setRejected(await rejectedEvents(user.id));
  }
  useEffect(() => {
    api<{ items: PlanItem[] }>("/student/recovery")
      .then((r) => setItems(r.items))
      .catch(async () =>
        setItems((await localDb.plans.get(user.id))?.items || []),
      );
    refresh();
  }, [user.id]);
  async function download(id: string) {
    setBusy(id);
    try {
      await downloadPack(user.id, id);
      setMessage("تم حفظ الدرس على جهازك.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">سيل يحضّر رحلتك</span>
          <h1>دروسك معك أينما كنت</h1>
          <p>تقدمك يُحفظ على الجهاز، وتبدأ المزامنة تلقائياً عند عودة الاتصال.</p>
        </div>
      </div>
      <div className="download-summary">
        <div>
          <Download />
          <strong>{count}</strong>
          <span>دروس متاحة دون اتصال</span>
        </div>
        <div>
          <RefreshCw />
          <strong>{pending}</strong>
          <span>أنشطة بانتظار المزامنة</span>
        </div>
        <button
          className="button"
          onClick={async () => {
            try {
              await synchronize(user.id);
              await refresh();
              setMessage((await rejectedEvents(user.id)).length ? "توجد أنشطة تحتاج مراجعة." : "اكتملت المزامنة.");
            } catch {
              setMessage(
                "لا يمكن الوصول إلى الخادم الآن. سيحاول سيل تلقائياً لاحقاً.",
              );
            }
          }}
        >
          زامن الآن
        </button>
      </div>
      {message && <div className="status-banner">{message}</div>}
      {rejected.length > 0 && (
        <div className="error">
          {rejected.length} أنشطة لم يقبلها الخادم. بقيت محفوظة على جهازك.
          {rejected.map((item) => <div key={item.id}>{item.reason || "سبب غير معروف"}</div>)}
        </div>
      )}
      <div className="table-card">
        <h2>حمّل درساً</h2>
        {items
          .filter((i) => i.type === "lesson")
          .slice(0, 15)
          .map((item) => (
            <div className="download-row" key={item.skill_id}>
              <div>
                <strong>{item.title}</strong>
                <small>
                  الصف {item.grade} · {item.minutes} دقائق
                </small>
              </div>
              <button
                className="button button-ghost button-small"
                disabled={busy === item.skill_id}
                onClick={() => download(item.skill_id)}
              >
                <Download size={16} />
                {busy === item.skill_id ? "جار التحميل" : "تحميل"}
              </button>
            </div>
          ))}
      </div>
      <p className="storage-note">
        <Info size={16} /> حذف بيانات المتصفح أو فقدان الجهاز قد يزيل التقدم
        الذي لم يُزامن بعد.
      </p>
    </div>
  );
}

export function AchievementsPage() {
  const [data, setData] = useState<{
    xp: number;
    level: number;
    streak: number;
    badges: { title: string; description: string; unlocked: boolean }[];
  } | null>(null);
  useEffect(() => {
    api<typeof data>("/student/achievements")
      .then(setData)
      .catch(() => {});
  }, []);
  return (
    <div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <Star size={16} /> إنجازاتك
          </span>
          <h1>كل خطوة تستحق الاحتفال</h1>
          <p>نحتفل بمحاولاتك وتقدمك، مهما كانت سرعة رحلتك.</p>
        </div>
      </div>
      <div className="report-grid">
        <div className="report-card">
          <span>نقاط الخبرة</span>
          <strong>{data?.xp ?? "—"}</strong>
        </div>
        <div className="report-card">
          <span>المستوى</span>
          <strong>{data?.level ?? "—"}</strong>
        </div>
        <div className="report-card">
          <span>سلسلة سيل المرنة</span>
          <strong>{data?.streak ?? "—"}</strong>
          <p>تسمح بمهلة قصيرة عند انقطاع التعلم.</p>
        </div>
      </div>
      <div className="badge-grid">
        {data?.badges.map((badge, i) => (
          <div
            className={`badge-card ${badge.unlocked ? "unlocked" : ""}`}
            key={badge.title}
          >
            <div className="badge-art">{["✦", "✧", "◇", "☼", "✳"][i]}</div>
            <h3>{badge.title}</h3>
            <p>{badge.description}</p>
            <span>{badge.unlocked ? "تم الفتح" : "بانتظار إنجازك"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
