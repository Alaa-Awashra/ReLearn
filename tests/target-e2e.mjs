import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs/promises";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
try {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/login");
  await page.locator('input[autocomplete="username"]').fill("demo_a");
  await page.locator('input[type="password"]').fill("Demo12345!");
  await page.locator("form button").click();
  await page.waitForURL("**/journey");
  await page.goto("http://127.0.0.1:4173/current");
  await page.locator("#upcoming-skill").waitFor();
  await page.waitForFunction(() => document.querySelectorAll("#upcoming-skill option").length > 1);
  const before = await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    const response = await fetch("/api/student/recovery", { headers: { Authorization: `Bearer ${token}` } });
    return response.json();
  });
  const options = await page.locator("#upcoming-skill option").evaluateAll(rows =>
    rows.map(row => row.value).filter(Boolean));
  const candidate = before.items.find(item => options.includes(item.skill_id) && item.prerequisites?.length);
  assert.ok(candidate, "a current-grade skill with prerequisites is available");
  await page.locator("#upcoming-skill").selectOption(candidate.skill_id);
  await page.waitForFunction(id => {
    const selection = document.querySelector("#upcoming-skill");
    return selection?.value === id;
  }, candidate.skill_id);
  const after = await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    const [profile, plan] = await Promise.all([
      fetch("/api/student/profile", { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch("/api/student/recovery", { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
    ]);
    return { profile, plan };
  });
  assert.equal(after.profile.target_skill_id, candidate.skill_id);
  const focused = after.plan.items.find(item => item.skill_id === candidate.skill_id);
  assert.ok(focused.target_relevant);
  assert.ok(focused.priority > candidate.priority);
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/current-target.png", fullPage: true });
  await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    await fetch("/api/student/target", {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ skill_id: null }),
    });
  });
  console.log("E2E: current-grade target selection and prerequisite priority passed");
} finally {
  await context.close();
  await browser.close();
}
