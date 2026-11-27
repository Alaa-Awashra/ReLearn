// Original synthetic fixture; it is not a Palestinian ministry document.
import { chromium } from "playwright";
import fs from "node:fs/promises";

const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.setContent(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>
    body { font-family: Arial, sans-serif; margin: 60px; color: #222; font-size: 27px; line-height: 1.8 }
    h1 { font-size: 35px } .math { direction: ltr; unicode-bidi: isolate; display: inline-block }
    .notice { font-size: 16px; color: #555 }
  </style><body><p class="notice">بيانات توضيحية — منهاج تجريبي غير معتمد</p>
  <h1>الوحدة: الكسور</h1><h2>الدرس: جمع الكسور</h2>
  <p>هدف التعلم: يجمع الطالب كسرين لهما مقام متساوٍ.</p>
  <p>نجمع البسطين ونحتفظ بالمقام: <span class="math">1/4 + 2/4 = 3/4</span>.</p>
  <p>مثال: ما ناتج <span class="math">2/5 + 1/5</span>؟ الناتج <span class="math">3/5</span>.</p>
  </body></html>`);
  await fs.mkdir("curriculum/fixtures", { recursive: true });
  await page.pdf({ path: "curriculum/fixtures/synthetic-arabic-math.pdf", format: "A4", printBackground: true });
  await page.screenshot({ path: "curriculum/fixtures/synthetic-arabic-math.jpg", type: "jpeg", quality: 82, fullPage: true });
} finally { await browser.close(); }
