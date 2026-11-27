import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext();
const base = "http://127.0.0.1:4173";
const username = `offline_diag_${Date.now()}`;
try {
  const registration = await context.request.post(`${base}/api/auth/register`, {
    data: { username, password: "StudentPass123!" },
  });
  assert.equal(registration.status(), 200);
  const { token, user } = await registration.json();
  const headers = { Authorization: `Bearer ${token}` };
  const onboarding = await context.request.put(`${base}/api/student/onboarding`, {
    headers,
    data: { grade: 9, semester: 1, minutes_daily: 15, connectivity: "intermittent" },
  });
  assert.equal(onboarding.status(), 200);
  await context.addInitScript(({ token, id }) => {
    localStorage.setItem("relearn-token", token);
    localStorage.setItem("relearn-active-account", id);
  }, { token, id: user.id });
  const page = await context.newPage();
  await page.goto(`${base}/assessment`);
  await page.getByLabel("إجابتك").waitFor({ timeout: 20000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByLabel("إجابتك").fill("definitely-wrong");
  await page.getByRole("button", { name: "تحقق من الإجابة" }).click();
  await page.getByText("إجابة محفوظة. نختار السؤال التالي", { exact: false }).waitFor();
  await context.setOffline(true);
  await page.getByLabel("إجابتك").fill("definitely-wrong");
  await page.getByRole("button", { name: "تحقق من الإجابة" }).click();
  await page.getByText("تم حفظ إجابتك على جهازك", { exact: false }).waitFor();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(`${base}/assessment`);
  try {
    await reopened.getByLabel("إجابتك").waitFor({ timeout: 20000 });
  } catch (error) {
    console.log("Offline reopened page:", await reopened.locator("body").innerText());
    throw error;
  }
  assert.match(await reopened.locator(".activity-top").innerText(), /2\s*\/\s*12/);
  await reopened.getByLabel("إجابتك").fill("definitely-wrong");
  await reopened.getByRole("button", { name: "تحقق من الإجابة" }).click();
  await reopened.getByText("تم حفظ إجابتك على جهازك", { exact: false }).waitFor();
  const localEvents = async () => reopened.evaluate(async (account) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("relearn-offline");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const events = await new Promise((resolve, reject) => {
      const request = db.transaction("events").objectStore("events").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return events.filter((event) => event.account === account && event.kind === "assessment_answer").length;
  }, user.id);
  assert.equal(await localEvents(), 2);
  await context.setOffline(false);
  await reopened.waitForFunction(async (account) => {
    const db = await new Promise((resolve) => {
      const request = indexedDB.open("relearn-offline");
      request.onsuccess = () => resolve(request.result);
    });
    const events = await new Promise((resolve) => {
      const request = db.transaction("events").objectStore("events").getAll();
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return events.filter((event) => event.account === account && event.kind === "assessment_answer").length === 0;
  }, user.id, { timeout: 30000 });
  let evidence = 0;
  for (let attempt = 0; attempt < 60 && evidence < 3; attempt++) {
    const knowledge = await context.request.get(`${base}/api/student/knowledge`, { headers });
    assert.equal(knowledge.status(), 200);
    const data = await knowledge.json();
    evidence = data.skills.reduce((sum, skill) => sum + skill.evidence, 0);
    if (evidence < 3) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(evidence >= 3, `Only ${evidence} diagnostic answers reached the server`);
  console.log("Offline diagnostic E2E: online-to-offline handoff, reopen, automatic sync passed");
} finally {
  await browser.close();
}
