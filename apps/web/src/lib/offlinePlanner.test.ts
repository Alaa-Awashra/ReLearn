import { describe, expect, it } from "vitest";
import { planDownloadedActivities } from "./offlinePlanner";
import type { PlanItem } from "./api";

const item = (skill_id: string, prerequisites: string[] = []): PlanItem => ({
  skill_id, title: skill_id, grade: 5, domain: "الكسور", minutes: 10,
  state: "recovery", type: "lesson", priority: 1, blocked: prerequisites.length > 0,
  today: false, reason: "دعم التعلم", prerequisites,
});

describe("provisional offline recovery planning", () => {
  it("unlocks a downloaded dependent activity after local mastery", () => {
    const items = [item("fractions"), item("ratios", ["fractions"])];
    const before = planDownloadedActivities(items, [], new Set(["fractions", "ratios"]), new Set(), 15);
    expect(before.find(row => row.skill_id === "ratios")?.blocked).toBe(true);
    const after = planDownloadedActivities(items,
      [{ skill_id: "fractions", evidence: 3, mastery: 0.95 }],
      new Set(["fractions", "ratios"]), new Set(), 15);
    expect(after[0].skill_id).toBe("ratios");
    expect(after[0].blocked).toBe(false);
    expect(after[0].today).toBe(true);
    expect(after.find(row => row.skill_id === "fractions")?.state).toBe("mastered");
  });

  it("never recommends unavailable content or exceeds the daily time budget", () => {
    const rows = planDownloadedActivities([item("one"), item("two"), item("three")], [],
      new Set(["one", "two"]), new Set(), 10);
    expect(rows.filter(row => row.today).map(row => row.skill_id)).toEqual(["one"]);
    expect(rows.find(row => row.skill_id === "three")?.blocked).toBe(true);
    expect(rows.find(row => row.skill_id === "three")?.available_offline).toBe(false);
  });
});
