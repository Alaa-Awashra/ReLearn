import type { PlanItem } from "./api";

type Estimate = { skill_id: string; mastery: number; evidence: number };

/** Limited provisional scheduling over already downloaded activities. */
export function planDownloadedActivities(
  items: PlanItem[], estimates: Estimate[], downloadedLessons: Set<string>,
  assessmentSkills: Set<string>, minutesDaily: number,
): PlanItem[] {
  const bySkill = new Map(estimates.map(state => [state.skill_id, state]));
  const original = new Map(items.map(item => [item.skill_id, item]));
  const mastered = (id: string) => {
    const state = bySkill.get(id);
    return Boolean(state && state.evidence >= 3 && state.mastery >= 0.9);
  };
  const mapped = items.map(item => {
    const complete = mastered(item.skill_id);
    const blockedByPrerequisite = (item.prerequisites || []).some(id =>
      !mastered(id) && original.has(id) && original.get(id)?.state !== "mastered");
    const available = item.type === "assessment"
      ? assessmentSkills.has(item.skill_id) : downloadedLessons.has(item.skill_id);
    return { ...item, state: complete ? "mastered" : item.state,
      blocked: blockedByPrerequisite || !available,
      available_offline: available,
      reason: complete ? "أتقنت هذه المهارة مؤقتاً على جهازك، وسنتحقق بعد المزامنة." : item.reason,
    };
  });
  mapped.sort((a, b) => Number(a.state === "mastered") - Number(b.state === "mastered")
    || Number(a.blocked) - Number(b.blocked) || b.priority - a.priority);
  let minutes = 0;
  return mapped.map(item => {
    const today = item.state !== "mastered" && !item.blocked && minutes + item.minutes <= minutesDaily;
    if (today) minutes += item.minutes;
    return { ...item, today };
  });
}
