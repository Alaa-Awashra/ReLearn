import Dexie, { type Table } from "dexie";
import { api, type Pack, type User, type PlanItem, type Question } from "./api";
import { checkMathAnswer } from "./math";
import { planDownloadedActivities } from "./offlinePlanner";

export type AssessmentPack = {
  account: string;
  assessment_id: string;
  max_questions: number;
  asked: string[];
  prior_question_ids: string[];
  question: Question | null;
  questions: (Question & { answer: string; version_id: string; grade: number; domain: string })[];
  edges: { source: string; target: string }[];
  states: Record<string, { mastery: number; evidence: number }>;
  manifest: { schema: number; curriculum_versions: string[]; content_sha256: string };
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${canonical(row[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function hashContent(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonical(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function validPack(pack: Pack): Promise<boolean> {
  if (!pack.manifest || pack.manifest.schema !== 1 || pack.manifest.curriculum_version_id !== pack.version) return false;
  const { key: _key, sha256: _sha256, manifest: _manifest, ...content } = pack as Pack & { key?: string };
  return pack.sha256 === pack.manifest.content_sha256 && await hashContent(content) === pack.sha256;
}

async function validAssessmentPack(pack: AssessmentPack): Promise<boolean> {
  if (!pack.manifest || pack.manifest.schema !== 1) return false;
  const { manifest: _manifest, ...content } = pack;
  return await hashContent(content) === pack.manifest.content_sha256;
}
export type LocalAssessmentSession = {
  account: string;
  assessment_id: string;
  asked: string[];
  question_id: string | null;
  states: Record<string, { mastery: number; evidence: number }>;
  complete: boolean;
};

export type PendingEvent = {
  id: string;
  account: string;
  device_id: string;
  kind: "practice_answer" | "mastery_answer" | "lesson_completed" | "assessment_answer";
  payload: Record<string, unknown>;
  created_at: string;
  status: "pending" | "rejected";
  reason?: string;
};
type LocalAnswer = {
  id: string;
  account: string;
  question_id: string;
  answer: string;
  correct: boolean;
  created_at: string;
};
type LessonProgress = {
  key: string;
  account: string;
  skill_id: string;
  completed_at: string;
};
export type LocalSkillState = {
  key: string;
  account: string;
  skill_id: string;
  mastery: number;
  evidence: number;
  provisional_xp: number;
  provisional: boolean;
  updated_at: string;
};
class RelearnDB extends Dexie {
  accounts!: Table<User, string>;
  plans!: Table<
    { account: string; items: PlanItem[]; updated_at: string },
    string
  >;
  packs!: Table<Pack & { key: string }, string>;
  events!: Table<PendingEvent, string>;
  answers!: Table<LocalAnswer, string>;
  lessonProgress!: Table<LessonProgress, string>;
  assessmentPacks!: Table<AssessmentPack, string>;
  assessmentSessions!: Table<LocalAssessmentSession, string>;
  skillStates!: Table<LocalSkillState, string>;
  constructor() {
    super("relearn-offline");
    this.version(1).stores({
      packs: "key,user_id",
      events: "id,account,status,created_at",
      answers: "id,account,question_id",
    });
    this.version(2).stores({
      accounts: "id,username",
      plans: "account",
      packs: "key,user_id",
      events: "id,account,status,created_at",
      answers: "id,account,question_id",
    });
    this.version(3).stores({
      accounts: "id,username",
      plans: "account",
      packs: "key,user_id",
      events: "id,account,status,created_at",
      answers: "id,account,question_id",
      lessonProgress: "key,account,skill_id",
    });
    this.version(4).stores({
      accounts: "id,username",
      plans: "account",
      packs: "key,user_id",
      events: "id,account,status,created_at",
      answers: "id,account,question_id",
      lessonProgress: "key,account,skill_id",
      assessmentPacks: "account,assessment_id",
      assessmentSessions: "account,assessment_id",
    });
    this.version(5).stores({
      accounts: "id,username",
      plans: "account",
      packs: "key,user_id",
      events: "id,account,status,created_at",
      answers: "id,account,question_id",
      lessonProgress: "key,account,skill_id",
      assessmentPacks: "account,assessment_id",
      assessmentSessions: "account,assessment_id",
      skillStates: "key,account,skill_id",
    });
  }
}
export const localDb = new RelearnDB();

export async function downloadAssessmentPack(account: string) {
  const pack = await api<AssessmentPack>("/offline/assessment-pack");
  if (pack.account !== account) throw new Error("حزمة التقييم لا تخص هذا الحساب");
  if (!(await validAssessmentPack(pack))) throw new Error("تعذر التحقق من سلامة حزمة التقييم");
  const previous = await localDb.assessmentSessions.get(account);
  const current: LocalAssessmentSession = previous?.assessment_id === pack.assessment_id
    ? previous
    : {
        account,
        assessment_id: pack.assessment_id,
        asked: pack.asked,
        question_id: pack.question?.id || null,
        states: pack.states,
        complete: !pack.question,
      };
  await localDb.transaction("rw", localDb.assessmentPacks, localDb.assessmentSessions, async () => {
    await localDb.assessmentPacks.put(pack);
    await localDb.assessmentSessions.put(current);
  });
  return { pack, session: current };
}

function diagnosticCorrect(expected: string, answer: string): boolean {
  return checkMathAnswer(expected, answer);
}

function nextOfflineQuestion(pack: AssessmentPack, session: LocalAssessmentSession, lastSkill: string, correct: boolean) {
  const seen = new Set(session.asked);
  const seenSkills = new Set(pack.questions.filter((q) => seen.has(q.id)).map((q) => q.skill_id));
  const seenDomains = new Set(pack.questions.filter((q) => seen.has(q.id)).map((q) => q.domain));
  const prior = new Set(pack.prior_question_ids);
  const candidates = pack.questions.filter((q) => !seen.has(q.id) && !prior.has(q.id));
  const score = (q: AssessmentPack["questions"][number]) => {
    const state = session.states[q.skill_id];
    const repeatedEvidence = !correct && q.skill_id === lastSkill && (state?.evidence || 0) < 2;
    const prerequisite = !correct && pack.edges.some((e) => e.source === q.skill_id && e.target === lastSkill);
    return (repeatedEvidence ? 4 : 0) + (prerequisite ? 2 : 0) + (!seenSkills.has(q.skill_id) ? 1 : 0)
      + (!seenDomains.has(q.domain) ? 0.6 : 0) + q.grade / 20 - (state?.evidence || 0) * 0.25;
  };
  return candidates.sort((a, b) => score(b) - score(a))[0] || null;
}

export async function saveOfflineAssessmentAnswer(account: string, answer: string) {
  const pack = await localDb.assessmentPacks.get(account);
  const current = await localDb.assessmentSessions.get(account);
  if (!pack || !current || pack.assessment_id !== current.assessment_id || !current.question_id || current.complete)
    throw new Error("التقييم غير محمل على هذا الجهاز");
  const question = pack.questions.find((q) => q.id === current.question_id);
  if (!question || current.asked.includes(question.id)) throw new Error("سؤال التقييم غير صالح");
  const correct = diagnosticCorrect(question.answer, answer);
  const prior = current.states[question.skill_id] || { mastery: 0.25, evidence: 0 };
  const numerator = prior.mastery * (correct ? 0.9 : 0.1);
  const denominator = numerator + (1 - prior.mastery) * (correct ? 0.2 : 0.8);
  const states = { ...current.states, [question.skill_id]: {
    mastery: Math.round((numerator / denominator) * 100000) / 100000,
    evidence: prior.evidence + 1,
  } };
  const updated: LocalAssessmentSession = { ...current, states, asked: [...current.asked, question.id] };
  const next = updated.asked.length < pack.max_questions ? nextOfflineQuestion(pack, updated, question.skill_id, correct) : null;
  updated.question_id = next?.id || null;
  updated.complete = !next;
  const id = crypto.randomUUID(), created_at = new Date().toISOString();
  await localDb.transaction("rw", localDb.answers, localDb.events, localDb.assessmentSessions, async () => {
    await localDb.answers.add({ id, account, question_id: question.id, answer, correct, created_at });
    await localDb.events.add({
      id, account, device_id: deviceId(), kind: "assessment_answer", created_at, status: "pending",
      payload: { assessment_id: pack.assessment_id, question_id: question.id, version_id: question.version_id, answer, offline: true },
    });
    await localDb.assessmentSessions.put(updated);
  });
  return { pack, session: updated };
}

export async function recordOnlineAssessmentAnswer(account: string, answeredId: string, skillId: string, mastery: number, nextId: string | null) {
  const session = await localDb.assessmentSessions.get(account);
  if (!session) return;
  await localDb.assessmentSessions.put({
    ...session,
    asked: session.asked.includes(answeredId) ? session.asked : [...session.asked, answeredId],
    question_id: nextId,
    complete: !nextId,
    states: {
      ...session.states,
      [skillId]: {
        mastery,
        evidence: (session.states[skillId]?.evidence || 0) + 1,
      },
    },
  });
}
const deviceId = () => {
  let id = localStorage.getItem("relearn-device");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("relearn-device", id);
  }
  return id;
};
export async function downloadPack(account: string, skillId: string) {
  const pack = await api<Pack>(`/offline/packs/${skillId}`);
  if (pack.user_id !== account) throw new Error("حساب غير متطابق");
  if (!(await validPack(pack))) throw new Error("تعذر التحقق من سلامة حزمة الدرس");
  await localDb.packs.put({ ...pack, key: `${account}:${skillId}` });
  const key = `${account}:${skillId}`;
  if (!(await localDb.skillStates.get(key))) await localDb.skillStates.put({
    key, account, skill_id: skillId, mastery: pack.skill.mastery ?? 0.25,
    evidence: pack.skill.evidence, provisional_xp: 0, provisional: false,
    updated_at: new Date().toISOString(),
  });
  return pack;
}
export async function findPack(account: string, skillId: string) {
  const pack = await localDb.packs.get(`${account}:${skillId}`);
  if (!pack || pack.user_id !== account) return undefined;
  // Legacy packs remain readable until refreshed; current packs are verified.
  if (!pack.manifest) return pack;
  return (await validPack(pack)) ? pack : undefined;
}
export async function saveOfflineAnswer(
  account: string,
  pack: Pack,
  questionId: string,
  answer: string,
) {
  const key = `${account}:${pack.skill.id}`;
  if ((await localDb.packs.get(key)) === undefined)
    throw new Error("الدرس غير محمل");
  const expected = pack.answers[questionId];
  if (!expected) throw new Error("سؤال غير متاح");
  const question = pack.questions.find(q => q.id === questionId);
  if (!question) throw new Error("سؤال غير متاح في حزمة الدرس");
  const correct = checkMathAnswer(expected.answer, answer);
  const previous = await localDb.skillStates.get(key) || {
    key, account, skill_id: pack.skill.id, mastery: pack.skill.mastery ?? 0.25,
    evidence: pack.skill.evidence, provisional_xp: 0, provisional: false,
    updated_at: new Date().toISOString(),
  };
  const priorAnswer = await localDb.answers.where("account").equals(account)
    .filter(row => row.question_id === questionId).first();
  const learning = question.purpose !== "mastery";
  const prior = Math.max(0.001, Math.min(0.999, previous.mastery));
  const numerator = prior * (correct ? 0.9 : 0.1);
  const denominator = numerator + (1 - prior) * (correct ? 0.2 : 0.8);
  const posterior = numerator / denominator;
  const mastery = priorAnswer ? previous.mastery : Math.round(
    (learning ? posterior + (1 - posterior) * 0.08 : posterior) * 100000,
  ) / 100000;
  const evidence = previous.evidence + (priorAnswer ? 0 : 1);
  const provisional_xp = previous.provisional_xp + (!priorAnswer && correct && learning ? 10 : 0)
    + (!priorAnswer && correct && !learning && evidence >= 3 && mastery >= 0.9 ? 15 : 0);
  const id = crypto.randomUUID();
  const created_at = new Date().toISOString();
  await localDb.transaction("rw", localDb.answers, localDb.events, localDb.skillStates, async () => {
    await localDb.answers.add({
      id,
      account,
      question_id: questionId,
      answer,
      correct,
      created_at,
    });
    await localDb.events.add({
      id,
      account,
      device_id: deviceId(),
      kind: question.purpose === "mastery" ? "mastery_answer" : "practice_answer",
      payload: { question_id: questionId, answer, offline: !navigator.onLine },
      created_at,
      status: "pending",
    });
    await localDb.skillStates.put({
      ...previous, mastery, evidence, provisional_xp, provisional: true,
      updated_at: created_at,
    });
  });
  return { correct, explanation: expected.explanation, mastery, evidence, provisional_xp };
}
export async function completeLesson(account: string, pack: Pack) {
  const key = `${account}:${pack.skill.id}`;
  if (await localDb.lessonProgress.get(key)) return;
  const id = crypto.randomUUID(),
    created_at = new Date().toISOString();
  await localDb.transaction(
    "rw",
    localDb.lessonProgress,
    localDb.events,
    async () => {
      await localDb.lessonProgress.add({
        key,
        account,
        skill_id: pack.skill.id,
        completed_at: created_at,
      });
      await localDb.events.add({
        id,
        account,
        device_id: deviceId(),
        kind: "lesson_completed",
        payload: {
          lesson_id: pack.lesson.id,
          skill_id: pack.skill.id,
          offline: !navigator.onLine,
        },
        created_at,
        status: "pending",
      });
    },
  );
}
let syncing = false;
export async function synchronize(account: string): Promise<number> {
  if (syncing) return 0;
  syncing = true;
  try {
    await api("/health");
    let synced = 0;
    while (true) {
      const batch = (
        await localDb.events
          .where("account")
          .equals(account)
          .filter((e) => e.status === "pending")
          .toArray()
      )
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .slice(0, 20);
      if (!batch.length) break;
      const response = await api<{
        acknowledgments: { id: string; status: string; reason?: string }[];
      }>("/sync/events", {
        method: "POST",
        body: JSON.stringify({
          events: batch.map(({ id, device_id, kind, payload }) => ({
            id,
            device_id,
            kind,
            payload,
          })),
        }),
      });
      await localDb.transaction("rw", localDb.events, async () => {
        for (const result of response.acknowledgments) {
          if (result.status === "acknowledged") {
            await localDb.events.delete(result.id);
            synced++;
          } else
            await localDb.events.update(result.id, {
              status: "rejected",
              reason: result.reason,
            });
        }
      });
      if (response.acknowledgments.length < batch.length) break;
    }
    if (synced) {
      try {
        const [plan, profile, knowledge] = await Promise.all([
          api<{ items: PlanItem[] }>("/student/recovery"),
          api<User>("/student/profile"),
          api<{ skills: { id: string; mastery: number | null; evidence: number }[] }>("/student/knowledge"),
        ]);
        const stillPending = await localDb.events.where("account").equals(account)
          .filter(event => event.status === "pending").toArray();
        const pendingSkills = new Set(stillPending.map(event => String(event.payload.skill_id || "")));
        for (const event of stillPending) {
          if (event.payload.question_id) {
            const pack = await localDb.packs.where("user_id").equals(account)
              .filter(item => item.questions.some(question => question.id === event.payload.question_id)).first();
            if (pack) pendingSkills.add(pack.skill.id);
          }
        }
        await localDb.transaction("rw", localDb.skillStates, async () => {
          for (const skill of knowledge.skills) {
            if (pendingSkills.has(skill.id)) continue;
            const key = `${account}:${skill.id}`;
            await localDb.skillStates.put({
              key, account, skill_id: skill.id, mastery: skill.mastery ?? 0.25,
              evidence: skill.evidence, provisional_xp: 0, provisional: false,
              updated_at: new Date().toISOString(),
            });
          }
        });
        await prepareUpcoming(account, plan.items, profile.minutes_daily);
      } catch {
        // Acknowledged events stay acknowledged. Content preparation retries on the next journey visit.
      }
    }
    return synced;
  } finally {
    syncing = false;
  }
}
export async function pendingCount(account: string) {
  return localDb.events
    .where("account")
    .equals(account)
    .filter((e) => e.status === "pending")
    .count();
}
export async function rejectedEvents(account: string) {
  return localDb.events
    .where("account")
    .equals(account)
    .filter((event) => event.status === "rejected")
    .toArray();
}
export async function packCount(account: string) {
  return localDb.packs.where("user_id").equals(account).count();
}
/** A bounded local view of the downloaded plan. The server replaces it after sync. */
export async function offlineRecoveryPlan(account: string, minutesDaily: number): Promise<PlanItem[]> {
  const stored = await localDb.plans.get(account);
  if (!stored) return [];
  const states = await localDb.skillStates.where("account").equals(account).toArray();
  const assessment = await localDb.assessmentPacks.get(account);
  const downloadedLessons = new Set<string>();
  for (const item of stored.items) {
    if (item.type === "lesson" && await findPack(account, item.skill_id))
      downloadedLessons.add(item.skill_id);
  }
  return planDownloadedActivities(stored.items, states, downloadedLessons,
    new Set(assessment?.questions.map(question => question.skill_id) || []), minutesDaily);
}
export async function prepareUpcoming(
  account: string,
  items: PlanItem[],
  minutesDaily: number,
) {
  await localDb.plans.put({
    account,
    items,
    updated_at: new Date().toISOString(),
  });
  let budget = minutesDaily * 3;
  for (const item of items) {
    if (budget <= 0) break;
    if (item.type !== "lesson" || item.blocked) continue;
    try {
      const cached = await findPack(account, item.skill_id);
      const current = cached?.manifest && await api<{ content_sha256: string }>(`/offline/packs/${item.skill_id}/manifest`);
      if (!cached?.manifest || cached.manifest.content_sha256 !== current?.content_sha256)
        await downloadPack(account, item.skill_id);
    } catch { break; }
    budget -= item.minutes;
  }
}
