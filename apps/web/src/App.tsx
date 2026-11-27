import { useEffect, useState } from "react";
import { lazy, Suspense } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  BookOpen,
  Compass,
  Download,
  Home,
  LogOut,
  Map,
  Medal,
  Menu,
  Signal,
  SignalZero,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  api,
  clearToken,
  getToken,
  post,
  saveToken,
  type User,
} from "./lib/api";
import { localDb, pendingCount, rejectedEvents, synchronize } from "./lib/offline";
import { Seal } from "./components/Seal";
const Journey = lazy(() => import("./Student").then(module => ({ default: module.Journey })));
const AssessmentPage = lazy(() => import("./Student").then(module => ({ default: module.AssessmentPage })));
const LessonPage = lazy(() => import("./Student").then(module => ({ default: module.LessonPage })));
const KnowledgePage = lazy(() => import("./Student").then(module => ({ default: module.KnowledgePage })));
const ProgressPage = lazy(() => import("./Student").then(module => ({ default: module.ProgressPage })));
const DownloadsPage = lazy(() => import("./Student").then(module => ({ default: module.DownloadsPage })));
const AchievementsPage = lazy(() => import("./Student").then(module => ({ default: module.AchievementsPage })));
const Admin = lazy(() => import("./Admin").then(module => ({ default: module.Admin })));

function Landing() {
  return (
    <div className="landing">
      <header className="public-header">
        <Link className="brand" to="/">
          <img src="/seal.svg" alt="" />
          <span>ReLearn</span>
        </Link>
        <nav>
          <a href="#how">كيف يعمل؟</a>
          <a href="#offline">التعلم دون اتصال</a>
          <Link to="/login">تسجيل الدخول</Link>
        </nav>
        <Link className="button button-small" to="/register">
          ابدأ رحلتك
        </Link>
      </header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <Sparkles size={17} /> التعلم دون انقطاع
            </span>
            <h1>
              كل طالب يستحق فرصة <em>ليكمل رحلته التعليمية.</em>
            </h1>
            <p>
              يكتشف ReLearn الفجوات المعرفية ويصمم لكل طالب مساراً شخصياً لاستعادة
              المعرفة ومتابعة تعلم الرياضيات بثقة، حتى دون اتصال بالإنترنت.
            </p>
            <div className="hero-actions">
              <Link className="button" to="/register">
                ابدأ التعلم الآن <span>←</span>
              </Link>
              <a className="button button-ghost" href="#how">
                اكتشف كيف يعمل
              </a>
            </div>
            <div className="hero-note">
              منهاج تجريبي غير معتمد · بيانات توضيحية
            </div>
          </div>
          <div className="hero-art">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <span className="art-star star-one">✦</span>
            <span className="art-star star-two">✳</span>
            <div className="hero-seal">
              <img src="/seal.svg" alt="سيل، رفيق رحلتك التعليمية" />
            </div>
            <div className="floating-card card-top">
              <Target size={20} /> مسارك الخاص يبدأ هنا
            </div>
            <div className="floating-card card-bottom">
              <span className="dot-green" /> تعلم حتى دون إنترنت
            </div>
          </div>
        </section>
        <section id="how" className="steps-section">
          <div className="section-heading">
            <span className="eyebrow">رحلة قصيرة، أثر كبير</span>
            <h2>نتعلم معاً، خطوة بخطوة</h2>
            <p>لا حاجة لإعادة كل شيء من البداية. نبدأ من حيث أنت.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card">
              <span className="feature-icon purple">
                <Compass />
              </span>
              <span className="feature-num">01</span>
              <h3>اكتشف مكانك</h3>
              <p>
                أسئلة تتكيف مع إجاباتك لتساعدنا على فهم المهارات التي أتقنتها
                والتي تحتاج إلى دعم.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-icon peach">
                <Map />
              </span>
              <span className="feature-num">02</span>
              <h3>اتبع مسارك</h3>
              <p>
                رحلة تعلم شخصية تعالج الأساسيات المهمة وتبقيك متصلاً بدروس صفك
                الحالي.
              </p>
            </article>
            <article id="offline" className="feature-card">
              <span className="feature-icon green">
                <Download />
              </span>
              <span className="feature-num">03</span>
              <h3>أكمل أينما كنت</h3>
              <p>
                حمّل دروسك مسبقاً، وتابع مع سيل دون اتصال. يُحفظ تقدمك ويُزامن عند
                عودة الإنترنت.
              </p>
            </article>
          </div>
        </section>
        <section className="invitation">
          <div>
            <span className="eyebrow">مع سيل، أنت لست وحدك</span>
            <h2>قد ينقطع التعليم، لكن لا ينبغي أن يتوقف المستقبل.</h2>
            <Link className="button button-light" to="/register">
              لنبدأ رحلتنا ←
            </Link>
          </div>
          <img src="/seal.svg" alt="سيل يرحب بك" />
        </section>
      </main>
      <footer>
        ReLearn · تعلم دون انقطاع{" "}
        <span>
          منصة تعليمية تجريبية للرياضيات · لا تمثل منهاجاً رسمياً ·{" "}
          <Link to="/privacy">الخصوصية</Link> · <Link to="/help">المساعدة</Link>
        </span>
      </footer>
    </div>
  );
}

function Information({ kind }: { kind: "privacy" | "help" }) {
  return (
    <div className="auth-page">
      <Link className="brand" to="/">
        <img src="/seal.svg" alt="" /> ReLearn
      </Link>
      <div className="auth-card" style={{ maxWidth: 650, textAlign: "right" }}>
        <h1>{kind === "privacy" ? "الخصوصية" : "المساعدة"}</h1>
        {kind === "privacy" ? (
          <>
            <p>
              يمكنك إنشاء حساب باسم مستعار. لا نطلب رقم هاتف أو موقعاً دقيقاً.
              نخزن إجاباتك وتقدمك لاقتراح دروس مناسبة، ونخزن الدروس المحملة
              والتقدم غير المتزامن على جهازك.
            </p>
            <p>
              لا ترسل المنصة معلومات الطالب الشخصية إلى مزود الذكاء الاصطناعي.
              يمكن حذف البيانات المحلية من إعدادات المتصفح، لكن حذفها قبل
              المزامنة قد يفقد التقدم غير المرسل.
            </p>
          </>
        ) : (
          <>
            <p>
              ابدأ بتسجيل الدخول أو إنشاء حساب، اختر صفك ووقت التعلم، ثم أجب عن
              أسئلة التقييم. يمكنك فتح درس من «رحلتي» وتحميله من «التحميلات»
              للدراسة دون اتصال.
            </p>
            <p>
              إذا انقطع الاتصال، سيحفظ سيل إجابات الدروس المحملة على جهازك. عند
              عودة الاتصال ووجود جلسة صالحة، تبدأ المزامنة تلقائياً.
            </p>
          </>
        )}
        <Link className="button" to="/">
          العودة للرئيسية
        </Link>
      </div>
    </div>
  );
}

function Auth({
  register,
  onLogin,
}: {
  register: boolean;
  onLogin: (user: User, token: string) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await post<{ token: string; user: User }>(
        `/auth/${register ? "register" : "login"}`,
        { username, password },
      );
      await localDb.accounts.put(result.user);
      onLogin(result.user, result.token);
      navigate(result.user.role === "admin" ? "/admin" : "/journey");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <Link className="brand" to="/">
        <img src="/seal.svg" alt="" /> ReLearn
      </Link>
      <div className="auth-card">
        <Seal
          mood="welcome"
          small
          message={
            register
              ? "خلينا نبدأ رحلة تعلّم جديدة!"
              : "اشتقت لك! لنكمل من حيث توقفنا."
          }
        />
        <h1>{register ? "أنشئ حسابك" : "أهلاً بعودتك"}</h1>
        <p>اسم مستعار يكفي. لا نحتاج إلى رقم هاتف أو موقعك.</p>
        <form onSubmit={submit}>
          <label>
            اسم المستخدم
            <input
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              dir="ltr"
            />
          </label>
          <label>
            كلمة المرور
            <input
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              dir="ltr"
            />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="button full" disabled={busy}>
            {busy ? "لحظة..." : register ? "إنشاء الحساب" : "تسجيل الدخول"}
          </button>
        </form>
        <div className="auth-switch">
          {register ? "لديك حساب؟" : "جديد هنا؟"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "سجل الدخول" : "أنشئ حساباً"}
          </Link>
        </div>
        <div className="demo-login">
          <strong>حسابات تجريبية</strong>
          <span>demo_a · demo_b · demo_c</span>
          <span>كلمة المرور: Demo12345!</span>
        </div>
      </div>
    </div>
  );
}

function Onboarding({
  user,
  update,
}: {
  user: User;
  update: (u: User) => void;
}) {
  const [grade, setGrade] = useState(user.grade);
  const [semester, setSemester] = useState(user.semester);
  const [academicBranch, setAcademicBranch] = useState(user.academic_branch || "");
  const [curriculumVersionId, setCurriculumVersionId] = useState(user.curriculum_version_id || "");
  const [minutes, setMinutes] = useState(user.minutes_daily);
  const [connectivity, setConnectivity] = useState(user.connectivity);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState<{
    id: string; grade: number; semester: number; academic_branch: string;
    academic_year: string; edition: string; title: string; demo: boolean;
  }[]>([]);
  const nav = useNavigate();
  useEffect(() => {
    api<typeof available>("/curriculum/available-grades")
      .then(setAvailable)
      .catch(() => setAvailable([]));
  }, []);
  const branches = Array.from(new Set(available.filter(version => version.grade === grade)
    .map(version => version.academic_branch || "")));
  const semesterOptions = [1, 2].filter(value => available.some(version =>
    version.grade === grade && version.semester !== undefined
    && (version.semester === 0 || version.semester === value)
    && (!version.academic_branch || version.academic_branch === academicBranch)));
  const versionChoices = available.filter(version => version.grade === grade
    && (version.semester === 0 || version.semester === semester)
    && (!version.academic_branch || version.academic_branch === academicBranch));
  const selectedVersionId = versionChoices.some(version => version.id === curriculumVersionId)
    ? curriculumVersionId : versionChoices[0]?.id || "";
  async function finish() {
    try {
      const u = await api<User>("/student/onboarding", {
        method: "PUT",
        body: JSON.stringify({
          grade,
          semester,
          academic_branch: grade === 11 ? academicBranch : "",
          curriculum_version_id: selectedVersionId || null,
          minutes_daily: minutes,
          connectivity,
        }),
      });
      if (user.curriculum_version_id !== u.curriculum_version_id || user.grade !== u.grade
          || user.semester !== u.semester || user.academic_branch !== u.academic_branch) {
        await localDb.transaction("rw", localDb.assessmentPacks, localDb.assessmentSessions,
          localDb.plans, async () => {
            await localDb.assessmentPacks.delete(user.id);
            await localDb.assessmentSessions.delete(user.id);
            await localDb.plans.delete(user.id);
          });
      }
      await localDb.accounts.put(u);
      update(u);
      nav("/assessment");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const screens = [
    <>
      <h2>أهلاً! أنا سيل</h2>
      <p>
        سنكتشف معاً ما تعرفه بالفعل، ثم نبني طريقاً قصيراً للمهارات التي تحتاجها.
      </p>
    </>,
    <>
      <h2>في أي صف تدرس حالياً؟</h2>
      <div className="grade-grid">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            className={grade === i + 1 ? "selected" : ""}
            onClick={() => {
              const selectedGrade = i + 1;
              const first = available.find(version => version.grade === selectedGrade);
              setGrade(selectedGrade);
              setAcademicBranch(selectedGrade === 11 ? first?.academic_branch || "" : "");
              setSemester(first?.semester === 2 ? 2 : 1);
              setCurriculumVersionId(first?.id || "");
            }}
            disabled={!available.some((v) => v.grade === i + 1)}
            key={i}
          >
            الصف {i + 1} {available.some((v) => v.grade === i + 1 && v.demo) ? "· تجريبي" : ""}
          </button>
        ))}
      </div>
      {available.some(version => version.demo) && <small>الإصدارات الموسومة «تجريبي» بيانات توضيحية غير معتمدة.</small>}
    </>,
    <>
      <h2>كيف يناسبك التعلم؟</h2>
      <label>
        الفصل الدراسي
        <select value={semester} onChange={(e) => setSemester(+e.target.value)}>
          {semesterOptions.map(value => <option value={value} key={value}>{value === 1 ? "الأول" : "الثاني"}</option>)}
        </select>
      </label>
      {grade === 11 && branches.some(Boolean) && <label>
        الفرع الأكاديمي
        <select value={academicBranch} onChange={event => {
          const selectedBranch = event.target.value;
          setAcademicBranch(selectedBranch);
          const first = available.find(version => version.grade === grade
            && (version.academic_branch === selectedBranch || !version.academic_branch));
          setSemester(first?.semester === 2 ? 2 : 1);
        }}>
          {branches.map(branch => <option key={branch} value={branch}>{branch || "منهاج مشترك"}</option>)}
        </select>
      </label>}
      {versionChoices.length > 1 && <label>
        إصدار المنهاج
        <select value={selectedVersionId} onChange={event => setCurriculumVersionId(event.target.value)}>
          {versionChoices.map(version => <option key={version.id} value={version.id}>
            {version.title} · {version.academic_year}{version.edition ? ` · ${version.edition}` : ""}
          </option>)}
        </select>
      </label>}
      <p>كم دقيقة يمكنك الدراسة كل يوم؟</p>
      <div className="choice-row">
        {[10, 15, 20, 30, 45].map((n) => (
          <button
            className={minutes === n ? "selected" : ""}
            onClick={() => setMinutes(n)}
            key={n}
          >
            {n} دقيقة
          </button>
        ))}
      </div>
    </>,
    <>
      <h2>كيف يكون اتصالك بالإنترنت؟</h2>
      <div className="stack-choices">
        {[
          ["reliable", "متاح غالباً"],
          ["intermittent", "متقطع أحياناً"],
          ["offline", "غير متاح كثيراً"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={connectivity === value ? "selected" : ""}
            onClick={() => setConnectivity(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <p>سنحضّر دروساً قادمة لتتابع تعلّمك عند انقطاع الاتصال.</p>
    </>,
    <>
      <h2>لنكتشف من أين نبدأ</h2>
      <p>
        هذا ليس امتحاناً مدرسياً ولا يؤثر على درجاتك. الأخطاء تساعدنا على اختيار
        الدروس المناسبة لك. يمكنك التوقف والعودة لاحقاً.
      </p>
    </>,
  ];
  return (
    <div className="onboarding">
      <div className="onboard-top">
        <span>
          خطوة {step + 1} من {screens.length}
        </span>
        <div className="progress">
          <span style={{ width: `${((step + 1) / screens.length) * 100}%` }} />
        </div>
      </div>
      <Seal mood={step === 4 ? "studying" : "welcome"} small />
      <div className="onboard-content">{screens[step]}</div>
      {error && <div className="error">{error}</div>}
      <div className="onboard-actions">
        {step > 0 && (
          <button
            className="button button-ghost"
            onClick={() => setStep(step - 1)}
          >
            السابق
          </button>
        )}
        <button
          className="button"
          onClick={() =>
            step === screens.length - 1 ? finish() : setStep(step + 1)
          }
        >
          {step === screens.length - 1 ? "ابدأ التقييم" : "التالي"} ←
        </button>
      </div>
    </div>
  );
}

const studentLinks = [
  ["/journey", "رحلتي", Home],
  ["/current", "منهاجي الحالي", BookOpen],
  ["/assessment", "التدرب", Target],
  ["/knowledge", "خريطة المعرفة", Map],
  ["/progress", "تقدمي", TrendingUp],
  ["/achievements", "الإنجازات", Medal],
  ["/downloads", "التحميلات", Download],
] as const;
function StudentShell({
  user,
  onLogout,
  update,
}: {
  user: User;
  onLogout: () => void;
  update: (user: User) => void;
}) {
  const loc = useLocation();
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState("");
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      try {
        await api("/health");
        if (!alive) return;
        setOnline(true);
        const count = await pendingCount(user.id);
        setPending(count);
        if (count) {
          setNotice("عاد الاتصال! سيل يقوم بمزامنة تقدمك.");
          await synchronize(user.id);
          setPending(await pendingCount(user.id));
          setNotice(
            (await rejectedEvents(user.id)).length
              ? "بعض الأنشطة تحتاج مراجعة. تفاصيلها في التحميلات."
              : "تمت مزامنة جميع إنجازاتك بنجاح!",
          );
        }
      } catch {
        if (alive) setOnline(false);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    const visible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [user.id]);
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <Link className="brand" to="/journey" onClick={() => setMenu(false)}>
          <img src="/seal.svg" alt="" /> ReLearn
        </Link>
        <div className="sidebar-caption">رحلتك التعليمية</div>
        <nav>
          {studentLinks.map(([path, label, Icon]) => (
            <Link
              key={path}
              to={path}
              onClick={() => setMenu(false)}
              className={loc.pathname === path ? "active" : ""}
            >
              <Icon size={21} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-profile">
            <span>{user.username.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.username}</strong>
              <small>الصف {user.grade}</small>
            </div>
          </div>
          <button onClick={onLogout}>
            <LogOut size={18} /> خروج
          </button>
        </div>
      </aside>
      <div className="main-area">
        <div className="topbar">
          <button
            className="mobile-menu"
            onClick={() => setMenu(!menu)}
            aria-label="افتح القائمة"
          >
            <Menu />
          </button>
          <span className="topbar-label">
            تعلم دون انقطاع <span>✦</span>
          </span>
          <div className="topbar-right">
            <span
              className={`connection ${online ? "is-online" : "is-offline"}`}
            >
              {online ? <Signal size={16} /> : <SignalZero size={16} />}{" "}
              {online ? "متصل" : "دون اتصال"}
            </span>
            {pending > 0 && (
              <span className="pending">{pending} بانتظار المزامنة</span>
            )}
          </div>
        </div>
        {(!online || notice) && (
          <div className="status-banner">
            <Seal small mood={!online ? "offline" : notice.includes("مزامنة") ? "syncing" : "happy"}
              message={online ? notice : "لا يوجد اتصال بالإنترنت، لكن يمكنك متابعة رحلتك التعليمية مع سيل. تقدمك محفوظ على جهازك."} />
          </div>
        )}
        <div className="page-wrap">
          <Suspense fallback={<div className="loading" role="status">جار تحميل رحلتك...</div>}>
          <Routes>
            <Route path="/journey" element={<Journey user={user} update={update} />} />
            <Route path="/current" element={<Journey user={user} update={update} current />} />
            <Route
              path="/assessment"
              element={<AssessmentPage user={user} />}
            />
            <Route path="/knowledge" element={<KnowledgePage user={user} />} />
            <Route path="/progress" element={<ProgressPage user={user} />} />
            <Route path="/achievements" element={<AchievementsPage />} />
            <Route path="/downloads" element={<DownloadsPage user={user} />} />
            <Route
              path="/lesson/:skillId"
              element={<LessonPage user={user} />}
            />
            <Route path="*" element={<Navigate to="/journey" />} />
          </Routes>
          </Suspense>
        </div>
      </div>
      <nav className="bottom-nav">
        {studentLinks.slice(0, 5).map(([path, label, Icon]) => (
          <Link
            key={path}
            to={path}
            className={loc.pathname === path ? "active" : ""}
          >
            <Icon size={21} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    async function restore() {
      if (getToken()) {
        const id = localStorage.getItem("relearn-active-account");
        if (!navigator.onLine && id) {
          const cached = await localDb.accounts.get(id);
          if (cached) setUser(cached);
        } else
          try {
            const u = await api<User>("/student/profile");
            setUser(u);
            await localDb.accounts.put(u);
          } catch {
            try {
              await api("/health");
            } catch {
              if (id) {
                const cached = await localDb.accounts.get(id);
                if (cached) setUser(cached);
              }
            }
          }
      }
      setLoading(false);
    }
    restore();
  }, []);
  function login(u: User, t: string) {
    saveToken(t);
    localStorage.setItem("relearn-active-account", u.id);
    setUser(u);
  }
  function logout() {
    clearToken();
    localStorage.removeItem("relearn-active-account");
    setUser(null);
  }
  if (loading)
    return (
      <div className="loading">
        <img src="/seal.svg" alt="" />
        لحظة، سيل يجهز رحلتك...
      </div>
    );
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/privacy" element={<Information kind="privacy" />} />
      <Route path="/help" element={<Information kind="help" />} />
      <Route
        path="/login"
        element={<Auth register={false} onLogin={login} />}
      />
      <Route path="/register" element={<Auth register onLogin={login} />} />
      <Route
        path="/onboarding"
        element={
          user ? (
            <Onboarding user={user} update={setUser} />
          ) : (
            <Navigate to="/login" />
          )
        }
      />
      <Route
        path="/admin/*"
        element={
          user?.role === "admin" ? (
            <Suspense fallback={<div className="loading" role="status">جار تحميل لوحة الإدارة...</div>}><Admin user={user} onLogout={logout} /></Suspense>
          ) : (
            <Navigate to="/login" />
          )
        }
      />
      <Route
        path="/*"
        element={
          user?.role === "student" ? (
            user.onboarding_done ? (
              <StudentShell user={user} onLogout={logout} update={setUser} />
            ) : (
              <Navigate to="/onboarding" />
            )
          ) : (
            <Navigate to="/login" />
          )
        }
      />
    </Routes>
  );
}
