export type User = {
  id: string;
  username: string;
  role: "student" | "admin";
  grade: number;
  semester: number;
  academic_branch: string;
  curriculum_version_id: string | null;
  target_skill_id: string | null;
  minutes_daily: number;
  connectivity: string;
  onboarding_done: boolean;
};
export type Skill = {
  id: string;
  title: string;
  description: string;
  grade: number;
  domain: string;
  minutes: number;
  status: string;
  mastery: number | null;
  evidence: number;
  review_due_at?: string | null;
};
export type PlanItem = {
  skill_id: string;
  title: string;
  grade: number;
  domain: string;
  minutes: number;
  state: string;
  type: string;
  priority: number;
  blocked: boolean;
  today: boolean;
  reason: string;
  target_relevant?: boolean;
  prerequisites?: string[];
  available_offline?: boolean;
};
export type Question = {
  id: string;
  skill_id: string;
  prompt: string;
  kind: string;
  options: string[];
  hint: string;
  purpose?: "diagnostic" | "practice" | "mastery";
};
export type Pack = {
  user_id: string;
  version: string;
  sha256: string;
  manifest: { schema: number; curriculum_version_id: string; content_sha256: string };
  skill: Skill;
  lesson: { id: string; title: string; explanation: string; example: string };
  questions: Question[];
  answers: Record<string, { answer: string; explanation: string }>;
};
const base = "";
export const getToken = () => localStorage.getItem("relearn-token");
export const saveToken = (value: string) =>
  localStorage.setItem("relearn-token", value);
export const clearToken = () => localStorage.removeItem("relearn-token");
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  if (init.body && !(init.body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}/api${path}`, {
    ...init,
    headers: { ...headers, ...init.headers },
    signal: init.signal ?? AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    let detail = "حدث خطأ. حاول مرة أخرى.";
    try {
      const error = await response.json();
      detail = typeof error.detail === "string" ? error.detail : detail;
    } catch {}
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}
export const post = <T>(path: string, data: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(data) });
