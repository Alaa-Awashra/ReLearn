"""Make an image-only PDF from the original synthetic Arabic math page."""

from pathlib import Path
import fitz

root = Path(__file__).resolve().parents[1] / "curriculum" / "fixtures"
pdf = fitz.open()
page = pdf.new_page(width=595, height=842)
page.insert_image(page.rect, filename=str(root / "synthetic-arabic-math.jpg"))
pdf.save(root / "synthetic-scanned-arabic-math.pdf")
pdf.close()
