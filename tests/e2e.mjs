import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs/promises";

const base = "http://127.0.0.1:4173";
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  serviceWorkers: "allow",
});
try {
  const page = await context.newPage();
  await page.goto(base, { waitUntil: "networkidle" });
  assert.match(await page.locator("h1").first().innerText(), /كل طالب يستحق/);
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/landing.png", fullPage: true });
  await page.goto(`${base}/login`);
  await page.getByLabel("اسم المستخدم").fill("demo_a");
  await page.getByLabel("كلمة المرور").fill("Demo12345!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL("**/journey");
  await page.getByText("كل خطوة تقربك من هدفك").waitFor();
  await page.locator(".path-row").first().waitFor();
  await page.screenshot({ path: "artifacts/journey.png", fullPage: true });
  const details = await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    const plan = await fetch("/api/student/recovery", {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json());
    const item = plan.items.find((i) => i.type === "lesson");
    if (!item) throw new Error("No lesson in plan");
    const pack = await fetch(`/api/offline/packs/${item.skill_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json());
    return { skillId: item.skill_id, answers: pack.answers };
  });
  await page.goto(`${base}/lesson/${details.skillId}`);
  await page.getByPlaceholder("اكتب إجابتك").waitFor();
  await page.waitForFunction(
    () => navigator.serviceWorker?.controller !== null,
  );
  await context.setOffline(true);
  const first = Object.values(details.answers)[0];
  await page.getByPlaceholder("اكتب إجابتك").fill(first.answer);
  await page.getByRole("button", { name: "تحقق من الإجابة" }).click();
  await page.getByText("إجابة صحيحة!").waitFor();
  await page.getByRole("button", { name: /السؤال التالي/ }).click();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(`${base}/lesson/${details.skillId}`, {
    waitUntil: "domcontentloaded",
  });
  await reopened.getByPlaceholder("اكتب إجابتك").waitFor({ timeout: 15000 });
  const pendingBefore = await reopened.evaluate(async () => {
    const request = indexedDB.open("relearn-offline");
    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const tx = request.result.transaction("events");
        const q = tx.objectStore("events").count();
        q.onsuccess = () => resolve(q.result);
        q.onerror = () => reject(q.error);
      };
      request.onerror = () => reject(request.error);
    });
  });
  assert.ok(pendingBefore >= 1);
  await context.setOffline(false);
  await reopened.evaluate(() => window.dispatchEvent(new Event("online")));
  await reopened.waitForFunction(
    async () => {
      const request = indexedDB.open("relearn-offline");
      return new Promise((resolve) => {
        request.onsuccess = () => {
          const tx = request.result.transaction("events");
          const q = tx.objectStore("events").count();
          q.onsuccess = () => resolve(q.result === 0);
        };
      });
    },
    { timeout: 20000 },
  );
  console.log(
    "E2E: landing, login, journey, offline lesson, reopen, and automatic sync passed",
  );
} finally {
  await browser.close();
}
