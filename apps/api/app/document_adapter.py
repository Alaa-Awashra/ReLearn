"""Page-aware PDF extraction. OCR output always requires human review."""

from dataclasses import dataclass
from pathlib import Path
from tempfile import NamedTemporaryFile
import os
import re

import fitz


@dataclass(frozen=True)
class ExtractedPage:
    number: int
    text: str
    confidence: float
    method: str
    review_required: bool
    structured_text: str = ""


def _content_length(value: str) -> int:
    return len(re.sub(r"<!--.*?-->|\s|[#*]", "", value, flags=re.S))


def _docling_pages(path: str, count: int) -> dict[int, str]:
    if os.getenv("ENABLE_DOCLING") != "1":
        return {}
    try:
        from docling.document_converter import DocumentConverter
    except ImportError as exc:
        raise RuntimeError("Docling is enabled but not installed") from exc
    result = DocumentConverter().convert(Path(path))
    try:
        return {
            number: result.document.export_to_markdown(
                page_no=number, traverse_pictures=True
            ).strip()
            for number in range(1, count + 1)
        }
    finally:
        result.input.release()


def _ocr_page(page: fitz.Page, engine) -> tuple[str, float]:
    # The saved source PDF remains the source of truth for equation/diagram review.
    with NamedTemporaryFile(suffix=".png", delete=False) as image:
        image_path = Path(image.name)
    try:
        page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False).save(image_path)
        lines: list[str] = []
        scores: list[float] = []
        for result in engine.predict(str(image_path)):
            data = result.json
            if not isinstance(data, dict):
                continue
            data = data.get("res", data)
            lines.extend(str(value) for value in data.get("rec_texts", []) if value)
            scores.extend(float(value) for value in data.get("rec_scores", []))
        return "\n".join(lines), sum(scores) / len(scores) if scores else 0.0
    finally:
        image_path.unlink(missing_ok=True)


def extract_pages(path: str) -> list[ExtractedPage]:
    with fitz.open(path) as pdf:
        if len(pdf) > 500:
            raise ValueError("الحد الأقصى 500 صفحة")
        # Structured extraction is opt-in because its models are large; page numbers
        # are retained even if Docling fails or cannot extract a scanned page.
        docling_failed = False
        try:
            structured = _docling_pages(path, len(pdf))
        except Exception:
            structured = {}
            docling_failed = os.getenv("ENABLE_DOCLING") == "1"
        ocr = None
        ocr_unavailable = False
        if os.getenv("ENABLE_PADDLE_OCR") == "1":
            try:
                from paddleocr import PaddleOCR

                ocr = PaddleOCR(
                    lang="ar", ocr_version="PP-OCRv5", device="cpu",
                    use_doc_orientation_classify=False,
                    use_doc_unwarping=False,
                    use_textline_orientation=False,
                )
            except Exception:
                # A missing/incompatible OCR runtime or unavailable model must
                # leave the page reviewable instead of failing the whole upload.
                ocr_unavailable = True
        output = []
        for number, page in enumerate(pdf, 1):
            plain = page.get_text("text")[:100000]
            richer = structured.get(number, "")[:100000]
            use_structured = _content_length(richer) > _content_length(plain)
            text = richer if use_structured else plain
            method = "docling" if use_structured else "pdf_text"
            if method == "pdf_text" and docling_failed:
                method = "docling_failed"
            confidence = 0.9 if method == "docling" else 1.0
            if _content_length(text) < 60 and ocr:
                try:
                    recognized, ocr_confidence = _ocr_page(page, ocr)
                    if _content_length(recognized) > _content_length(text):
                        text = recognized[:100000]
                        method = "paddle_ocr"
                        # OCR confidence covers print recognition, not mathematical truth.
                        confidence = min(0.75, round(ocr_confidence, 3))
                except Exception:
                    method = "ocr_failed"
            elif _content_length(text) < 60 and ocr_unavailable:
                method = "ocr_unavailable"
            output.append(
                ExtractedPage(
                    number=number,
                    text=text,
                    confidence=confidence if _content_length(text) >= 60 else min(confidence, 0.4),
                    method=method,
                    review_required=method in ("paddle_ocr", "ocr_failed", "ocr_unavailable", "docling_failed") or _content_length(text) < 60,
                    structured_text=richer,
                )
            )
        return output
