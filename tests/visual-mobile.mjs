import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs/promises";

const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
try {
  const page = await context.newPage();
  await fs.mkdir("artifacts", { recursive: true });
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await page.screenshot({ path: "artifacts/mobile-landing.png", fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "landing horizontal overflow");
  await page.goto("http://127.0.0.1:4173/login");
  await page.getByLabel("اسم المستخدم").fill("demo_a");
  await page.getByLabel("كلمة المرور").fill("Demo12345!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL("**/journey");
  await page.getByText("كل خطوة تقربك من هدفك").waitFor();
  await page.locator(".path-row").first().waitFor();
  await page.screenshot({ path: "artifacts/mobile-journey.png", fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "journey horizontal overflow");
  console.log("Mobile landing and journey rendered without horizontal overflow");
} finally {
  await browser.close();
}
