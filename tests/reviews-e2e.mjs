import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
try {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173");
  const outcome = await page.evaluate(async username => {
    const register = await fetch("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: "StudentPass123!" }),
    }).then(r => r.json());
    if (!register.token) throw new Error(JSON.stringify(register));
    const headers = { Authorization: `Bearer ${register.token}`, "Content-Type": "application/json" };
    const onboard = await fetch("/api/student/onboarding", {
      method: "PUT", headers,
      body: JSON.stringify({ grade: 9, semester: 1, minutes_daily: 15, connectivity: "intermittent" }),
    });
    if (!onboard.ok) throw new Error(await onboard.text());
    localStorage.setItem("relearn-token", register.token);
    localStorage.setItem("relearn-active-account", register.user.id);
    const plan = await fetch("/api/student/recovery", { headers }).then(r => r.json());
    let pack;
    for (const item of plan.items.filter(row => !row.blocked)) {
      const response = await fetch(`/api/offline/packs/${item.skill_id}`, { headers });
      if (response.ok) { pack = await response.json(); break; }
    }
    if (!pack) throw new Error("No eligible lesson fixture");
    const question = pack.questions.find(row => row.purpose === "practice");
    const answer = pack.answers[question.id].answer;
    const practiced = await fetch("/api/student/practice/answer", {
      method: "POST", headers,
      body: JSON.stringify({ question_id: question.id, answer, event_id: crypto.randomUUID() }),
    });
    if (!practiced.ok) throw new Error(await practiced.text());
    const reviews = await fetch("/api/student/reviews", { headers }).then(r => r.json());
    return { skillId: pack.skill.id, upcoming: reviews.upcoming };
  }, `review_${Date.now().toString(36)}`);
  assert.ok(outcome.upcoming.some(item => item.skill.id === outcome.skillId));
  await page.goto("http://127.0.0.1:4173/progress");
  await page.getByText("المراجعة القادمة:", { exact: false }).waitFor();
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/reviews-progress.png", fullPage: true });
  console.log("E2E: accepted practice schedules a visible upcoming review");
} finally {
  await context.close();
  await browser.close();
}
