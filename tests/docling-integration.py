"""Run with the optional Docling environment; real model/PDF integration test."""

import os
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "apps" / "api"))
os.environ["ENABLE_DOCLING"] = "1"
os.environ.pop("ENABLE_PADDLE_OCR", None)

from app.document_adapter import extract_pages  # noqa: E402

pages = extract_pages(str(root / "curriculum" / "fixtures" / "synthetic-arabic-math.pdf"))
assert len(pages) == 1
page = pages[0]
assert "الكسور" in page.structured_text, "Docling did not preserve Arabic content"
assert "1/4" in page.structured_text, "Docling did not preserve fraction notation"
assert page.number == 1
print(f"Docling real PDF: page={page.number}, structured_chars={len(page.structured_text)}, selected={page.method}")
