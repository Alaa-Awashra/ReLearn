import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const apiDir = fileURLToPath(new URL("../apps/api/", import.meta.url));
const cleanupScript = fileURLToPath(new URL("./admin-students-cleanup.py", import.meta.url));
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
try {
  const username = `admin_ui_${Date.now().toString(36)}`;
  const password = "StudentPass123!";
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/login");
  await page.locator('input[autocomplete="username"]').fill(process.env.RELEARN_ADMIN_USERNAME || "demo_admin");
  await page.locator('input[type="password"]').fill(process.env.RELEARN_ADMIN_PASSWORD || "DemoAdmin123!");
  await page.locator("form button").click();
  await page.waitForURL("**/admin");
  await page.goto("http://127.0.0.1:4173/admin/students");
  const form = page.locator("form.table-card");
  await form.locator("input").nth(0).fill(username);
  await form.locator('input[type="password"]').fill(password);
  await form.locator("select").selectOption("8");
  await form.getByRole("button", { name: "إنشاء حساب" }).click();
  const row = page.locator(".skill-row").filter({ hasText: username });
  await row.waitFor();
  const studentToken = await page.evaluate(async ({ username, password }) => {
    const response = await fetch("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) throw new Error(await response.text());
    return (await response.json()).token;
  }, { username, password });
  await row.getByRole("button", { name: "إيقاف الحساب" }).click();
  await row.getByRole("button", { name: "تفعيل الحساب" }).waitFor();
  const denied = await page.evaluate(async ({ username, password, token }) => {
    const [profile, login] = await Promise.all([
      fetch("/api/student/profile", { headers: { Authorization: `Bearer ${token}` } }),
      fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }) }),
    ]);
    return [profile.status, login.status];
  }, { username, password, token: studentToken });
  assert.deepEqual(denied, [401, 401]);
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/admin-students.png", fullPage: true });
  await row.getByRole("button", { name: "تفعيل الحساب" }).click();
  await row.getByRole("button", { name: "إيقاف الحساب" }).waitFor();
  console.log("E2E: administrator created, deactivated, and restored a student account");
} finally {
  await context.close();
  await browser.close();
  execFileSync("python", [cleanupScript], { cwd: apiDir });
}
