import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const apiDir = fileURLToPath(new URL("../apps/api/", import.meta.url));
const fixtureScript = fileURLToPath(new URL("./edition-fixture.py", import.meta.url));
const fixtureId = execFileSync("python", [fixtureScript, "setup"], {
  cwd: apiDir, encoding: "utf8",
}).trim();
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/register");
  await page.locator('input[autocomplete="username"]').fill(`edition_ui_${Date.now().toString(36)}`);
  await page.locator('input[type="password"]').fill("StudentPass123!");
  await page.locator("form button").click();
  await page.waitForURL("**/onboarding");
  const next = page.getByRole("button", { name: /التالي/ });
  await next.click();
  await page.getByRole("button", { name: /الصف 9/ }).click();
  await next.click();
  const selector = page.getByLabel("إصدار المنهاج");
  await selector.selectOption(fixtureId);
  assert.equal(await selector.inputValue(), fixtureId);
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/edition-onboarding.png", fullPage: true });
  await next.click();
  await next.click();
  await page.getByRole("button", { name: /ابدأ التقييم/ }).click();
  await page.waitForURL("**/assessment");
  const state = await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    const headers = { Authorization: `Bearer ${token}` };
    return {
      profile: await fetch("/api/student/profile", { headers }).then(r => r.json()),
      plan: await fetch("/api/student/recovery", { headers }).then(r => r.json()),
    };
  });
  assert.equal(state.profile.curriculum_version_id, fixtureId);
  assert.equal(state.profile.grade, 9);
  assert.ok(state.plan.items.length > 0);
  assert.ok(state.plan.items.every(item => item.grade === 9));
  console.log("E2E: two-edition onboarding selects and persists the intended edition");
} finally {
  if (browser) await browser.close();
  execFileSync("python", [fixtureScript, "cleanup"], { cwd: apiDir });
}
