import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs/promises";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
try {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/login");
  await page
    .getByLabel("اسم المستخدم")
    .fill(process.env.RELEARN_ADMIN_USERNAME || "demo_admin");
  await page
    .getByLabel("كلمة المرور")
    .fill(process.env.RELEARN_ADMIN_PASSWORD || "DemoAdmin123!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL("**/admin");
  await page.getByText("مرحباً بك في ReLearn").waitFor();
  await page.screenshot({ path: "artifacts/admin.png", fullPage: true });
  await page.getByRole("link", { name: "الخريطة المعرفية", exact: true }).click();
  await page.getByRole("region", { name: "رسم المهارات والعلاقات" }).waitFor();
  const graphNodes = page.locator(".graph-canvas .react-flow__node");
  await graphNodes.first().waitFor();
  assert.ok(await graphNodes.count() >= 20);
  await page.screenshot({ path: "artifacts/admin-graph.png", fullPage: true });
  await graphNodes.first().click();
  assert.ok(await page.getByLabel("المهارة السابقة").inputValue());
  await page.getByRole("link", { name: "المناهج", exact: true }).click();
  await page.getByText("المستندات التعليمية").waitFor();
  await page.getByLabel("عنوان المستند").fill(`Synthetic upload ${Date.now()}`);
  const fixture = await fs.readFile("curriculum/fixtures/synthetic-math.pdf");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "synthetic-math.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.concat([fixture, Buffer.from(`\n% run ${Date.now()}`)]),
    });
  await page.getByRole("button", { name: "ارفع وابدأ المعالجة" }).click();
  await page.getByText("Synthetic upload", { exact: false }).first().waitFor();
  const docs = await page.evaluate(async () => {
    const token = localStorage.getItem("relearn-token");
    return fetch("/api/admin/documents", {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json());
  });
  assert.ok(docs.length >= 1);
  console.log(
    "Admin E2E: login, graph selection, curriculum navigation, and PDF upload passed",
  );
} finally {
  await browser.close();
}
