import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs/promises";

const base = "http://127.0.0.1:4173";
const username = `mastery_browser_${Date.now()}`;
const register = await fetch(`${base}/api/auth/register`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username, password: "StudentPass123!" }),
});
assert.equal(register.status, 200);
const credentials = await register.json();
const headers = { Authorization: `Bearer ${credentials.token}`, "Content-Type": "application/json" };
const onboard = await fetch(`${base}/api/student/onboarding`, {
  method: "PUT", headers,
  body: JSON.stringify({ grade: 9, semester: 1, minutes_daily: 15, connectivity: "intermittent" }),
});
assert.equal(onboard.status, 200);
const user = await onboard.json();
const knowledge = await fetch(`${base}/api/student/knowledge`, { headers }).then(r => r.json());
const skill = knowledge.skills.find(row => row.title === "جمع الكسور المتشابهة");
assert.ok(skill);

const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const context = await browser.newContext({ viewport: { width: 1200, height: 850 }, serviceWorkers: "allow" });
try {
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(({ token, account }) => {
    localStorage.setItem("relearn-token", token);
    localStorage.setItem("relearn-active-account", account);
  }, { token: credentials.token, account: user.id });
  await page.goto(`${base}/lesson/${skill.id}`);
  await page.getByPlaceholder("اكتب إجابتك").waitFor();
  const pack = await fetch(`${base}/api/offline/packs/${skill.id}`, { headers }).then(r => r.json());
  assert.deepEqual(pack.questions.map(q => q.purpose), ["practice", "practice", "mastery"]);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByPlaceholder("اكتب إجابتك").waitFor();
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
  await context.setOffline(true);
  for (const [index, question] of pack.questions.entries()) {
    if (index === 2) {
      await page.getByText("تحقق من الإتقان · سؤال جديد").waitFor();
      await fs.mkdir("artifacts", { recursive: true });
      await page.screenshot({ path: "artifacts/mastery-checkpoint.png", fullPage: true });
    }
    await page.getByPlaceholder("اكتب إجابتك").fill(pack.answers[question.id].answer);
    await page.getByRole("button", { name: "تحقق من الإجابة" }).click();
    await page.getByText("إجابة صحيحة!").waitFor();
    await page.getByRole("button", { name: index === 2 ? /أنهِ الدرس/ : /السؤال التالي/ }).click();
  }
  await page.getByText("أنهيت الدرس!").waitFor();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(`${base}/lesson/${skill.id}`, { waitUntil: "domcontentloaded" });
  await reopened.getByText("أنهيت الدرس!").waitFor({ timeout: 15000 });
  const count = async () => reopened.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("relearn-offline");
    request.onsuccess = () => {
      const tx = request.result.transaction("events");
      const result = tx.objectStore("events").count();
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    };
    request.onerror = () => reject(request.error);
  }));
  assert.equal(await count(), 4);
  const localState = async () => reopened.evaluate((key) => new Promise((resolve, reject) => {
    const request = indexedDB.open("relearn-offline");
    request.onsuccess = () => {
      const tx = request.result.transaction("skillStates");
      const result = tx.objectStore("skillStates").get(key);
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    };
    request.onerror = () => reject(request.error);
  }), `${user.id}:${skill.id}`);
  const provisional = await localState();
  assert.equal(provisional.provisional, true);
  assert.equal(provisional.evidence, 3);
  assert.equal(provisional.provisional_xp, 35);
  const queued = await reopened.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("relearn-offline");
    request.onsuccess = () => {
      const tx = request.result.transaction("events");
      const result = tx.objectStore("events").getAll();
      result.onsuccess = () => resolve(result.result.map(({ id, device_id, kind, payload }) => ({ id, device_id, kind, payload })));
      result.onerror = () => reject(result.error);
    };
    request.onerror = () => reject(request.error);
  }));
  await context.setOffline(false);
  await reopened.evaluate(() => window.dispatchEvent(new Event("online")));
  await reopened.waitForFunction(async () => {
    const request = indexedDB.open("relearn-offline");
    return new Promise(resolve => {
      request.onsuccess = () => {
        const tx = request.result.transaction("events");
        const result = tx.objectStore("events").count();
        result.onsuccess = () => resolve(result.result === 0);
      };
    });
  }, undefined, { timeout: 30000 });
  let mastered;
  for (let attempt = 0; attempt < 20; attempt++) {
    const after = await fetch(`${base}/api/student/knowledge`, { headers, cache: "no-store" }).then(r => r.json());
    mastered = after.skills.find(row => row.id === skill.id);
    if (mastered?.status === "mastered") break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.equal(mastered?.status, "mastered", JSON.stringify({ skillId: skill.id, mastered }));
  assert.equal(mastered.evidence, 3);
  let dashboard;
  for (let attempt = 0; attempt < 20; attempt++) {
    dashboard = await fetch(`${base}/api/student/dashboard`, { headers, cache: "no-store" }).then(r => r.json());
    if (dashboard.xp === 40) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.equal(dashboard?.xp, 40);
  await reopened.waitForFunction(async (key) => {
    const request = indexedDB.open("relearn-offline");
    return new Promise(resolve => {
      request.onsuccess = () => {
        const tx = request.result.transaction("skillStates");
        const result = tx.objectStore("skillStates").get(key);
        result.onsuccess = () => resolve(result.result?.provisional === false && result.result?.evidence === 3);
      };
    });
  }, `${user.id}:${skill.id}`, { timeout: 30000 });
  const repeated = await fetch(`${base}/api/sync/events`, {
    method: "POST", headers, body: JSON.stringify({ events: queued }),
  }).then(r => r.json());
  assert.ok(repeated.acknowledgments.every(row => row.status === "acknowledged" && row.result.duplicate));
  const afterRepeat = await fetch(`${base}/api/student/dashboard`, { headers, cache: "no-store" }).then(r => r.json());
  assert.equal(afterRepeat.xp, 40);
  console.log("Offline mastery E2E: pack, three answers, checkpoint, close/reopen, auto sync, BKT and XP passed");
} finally {
  await browser.close();
}
