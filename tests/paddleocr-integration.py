"""Run with optional PaddleOCR CPU runtime; real image-only PDF OCR test."""

import os
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "apps" / "api"))
os.environ["ENABLE_PADDLE_OCR"] = "1"
os.environ.pop("ENABLE_DOCLING", None)

from app.document_adapter import extract_pages  # noqa: E402

pages = extract_pages(str(root / "curriculum" / "fixtures" / "synthetic-scanned-arabic-math.pdf"))
assert len(pages) == 1
page = pages[0]
print(f"PaddleOCR real scan: method={page.method}, confidence={page.confidence}, arabic_chars={len(re.findall(r'[\u0600-\u06ff]', page.text))}")
print(page.text[:500])
if page.method != "paddle_ocr":
    import fitz
    from paddleocr import PaddleOCR
    from app.document_adapter import _ocr_page
    engine = PaddleOCR(lang="ar", ocr_version="PP-OCRv5", device="cpu",
                       use_doc_orientation_classify=False, use_doc_unwarping=False,
                       use_textline_orientation=False)
    with fitz.open(str(root / "curriculum" / "fixtures" / "synthetic-scanned-arabic-math.pdf")) as pdf:
        print("Direct OCR diagnostic:", _ocr_page(pdf[0], engine))
assert page.method == "paddle_ocr", "Arabic OCR runtime failed or returned no text"
assert len(re.findall(r"[\u0600-\u06ff]", page.text)) >= 10, "Arabic recognition did not return enough text"
assert page.review_required, "OCR content must require human review"
