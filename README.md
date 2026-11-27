# ReLearn — تعلم دون انقطاع

An Arabic-first mathematics recovery application with a synthetic demonstration curriculum. ReLearn combines a prerequisite graph, adaptive diagnostic selection, Bayesian mastery updates, a time-budgeted recovery planner, short lessons, and persistent offline practice. **The demo curriculum is not an approved Palestinian curriculum.** Administrators can upload their own PDFs and review draft content before publication.

## What runs today

- Student and administrator accounts, with private administrator creation.
- 22 synthetic skills, 110 questions including separate mastery variants, cross-grade prerequisites, lessons, and three demo students with different evidence.
- Adaptive diagnostic questions, mastery updates, readiness coverage, distinct generated recovery journeys, and two student tracks.
- Evidence-driven review dates on the progress page. A missed review does not lower mastery; review intervals are provisional heuristics.
- Published grade/semester choices, source-defined grade 11 branches, and curriculum editions during onboarding. Assessment and recovery target the chosen edition. In **منهاجي الحالي**, students can choose an upcoming current-grade skill; DALRA then prioritizes its missing prerequisites.
- Original Seal SVG, RTL student and administrator screens, local Arabic font files, and installable PWA shell.
- IndexedDB lesson and diagnostic packs, durable answer queue, automatic sync on reconnection, server deduplication, XP, streaks, achievements, and local answer feedback.
- PDF upload, page text and optional Docling structure extraction, source page review, manual content authoring, evidence-checked AI draft skill/outcome/relationship proposals, publication gates, graph cycle checks, aggregate gap analytics, and validated JSON package export/import.
- Per-page extraction method and review flags, with administrator-only rendered source page images. Optional Docling and Arabic PaddleOCR adapters can be enabled after their model dependencies are installed.

See [Architecture](docs/ARCHITECTURE.md), [Feature audit](docs/FEATURE_AUDIT.md), [Progress and limitations](docs/PROGRESS.md), and [Third-party notices](THIRD-PARTY-NOTICES.md).

## Local setup (PowerShell)

Requires Python 3.12 and Node 24. PostgreSQL is optional for local evaluation; the API defaults to a SQLite file.

```powershell
cd C:\SEAL\SEAL
npm ci
cd apps\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
alembic upgrade head
python -m app.seed
python -m app.create_admin
python -m uvicorn app.main:app --host 127.0.0.1 --port 8765
```

In a second terminal:

```powershell
cd C:\SEAL\SEAL
npm run dev
```

Open <http://localhost:5173>. API documentation is at <http://127.0.0.1:8765/docs>. The test accounts are `demo_a`, `demo_b`, and `demo_c`, each with password `Demo12345!`; change or remove these in a non-demo deployment. Create the administrator with the interactive script above. The development server builds without offline shell caching; use the production preview to test full PWA behavior:

```powershell
npm run build
npm run preview -w apps/web
```

Open <http://localhost:4173>. The preview proxies `/api` to port 8765.

To check the current-grade target in the local browser preview, run `node tests/target-e2e.mjs` from the repository root. The script signs in with the synthetic `demo_a` account, selects an upcoming skill, checks the changed server recovery priority, and clears the selection. The synthetic grade 11 branch and two-edition fixture is covered by `python -m pytest tests/test_core.py::test_semester_and_source_defined_branch_scope -q` from `apps/api`.

Run `node tests/reviews-e2e.mjs` to create a synthetic student, submit practice, and verify that the progress page shows the upcoming review.

Run `node tests/edition-e2e.mjs` to exercise the RTL onboarding edition selector with a temporary synthetic second edition. The script is restricted to the local SQLite database and removes its fixture afterward.

## Docker / PostgreSQL

Copy `.env.example` to `.env`, replace `SECRET_KEY` with a long random string, then run:

```powershell
docker compose up -d db
docker compose run --rm api alembic upgrade head
docker compose run --rm api python -m app.seed
docker compose run --rm api python -m app.create_admin
docker compose up --build -d api web
```

Open <http://localhost:5173>. Docker Desktop's Linux engine was unavailable in the development environment, so this Compose path was authored but not executed here. Back up the PostgreSQL volume with `pg_dump -U relearn relearn > relearn.sql`; restore with `psql -U relearn relearn < relearn.sql` in a configured database environment. Keep backups and the upload directory outside source control.

## Upload and publish curriculum content

1. Sign in as administrator and open **المناهج**.
2. Upload a PDF with its grade, semester or full-year scope, title, academic year, edition, document type, source URL, and optional grade 11 branch exactly as written in the source. Uploaded files remain private local files. The parser stores page text and draft heading-based skill candidates.
3. Inspect the extracted pages and source page references. If `AI_API_URL`, `AI_API_KEY`, and `AI_MODEL` are configured, use the optional AI proposal button. AI results are drafts and require review.
4. Edit or create skills, add prerequisite edges, author diagnostic and practice questions, author a lesson, and publish each item.
5. Publish the curriculum version. A version requires a published skill and lesson with a published practice question. Draft versions remain hidden from students.

The optional AI endpoint expects an OpenAI-compatible HTTPS chat-completions API. Set `AI_API_URL` to the complete endpoint URL; keys stay on the API server. With no credentials, the application uses stored explanations and deterministic feedback. AI analysis processes page batches asynchronously; proposals require an exact source quote and remain drafts. A failed batch can be retried without duplicating accepted skills or edges. By default, PyMuPDF extracts page text. To enable structured Docling processing, install `apps/api/requirements-docling.txt` in the API environment and set `ENABLE_DOCLING=1`. To enable Arabic scanned-page fallback, install `apps/api/requirements-ocr.txt` and set `ENABLE_PADDLE_OCR=1`. The first enabled run may download substantial model files. Docling 2.154.0 was exercised against an original synthetic Arabic PDF; PaddleOCR is optional and its current live test status is in `docs/PROGRESS.md`. OCR confidence measures text recognition only; always inspect equations and diagrams using the original page image before approving content.

The administrator **التصدير** page exports a `relearn-curriculum-4` JSON package containing curriculum versions, source document metadata, skills, learning outcomes, graph edges, questions, and lessons. It excludes students and textbook binaries. Import accepts version 3 and 4 packages, checks a SHA-256 manifest, references, and prerequisite cycles, then creates new draft IDs. Re-upload the source PDF before expecting imported source page images. The package can be imported without changing source code.

## Offline demonstration

1. Use the **production preview** on localhost and log in as `demo_a`.
2. Open a recovery lesson online. It downloads a versioned lesson pack to IndexedDB. The journey also prepares relevant upcoming lessons automatically where available.
3. Disable the browser network, answer a practice question, and close the tab.
4. Reopen the lesson while still offline. The answer and position are restored from IndexedDB.
5. Restore connectivity. The app checks the backend when visible, on the online event, and every 30 seconds while open. It uploads pending answers in batches and deletes each local queue entry only after acknowledgment.

The diagnostic page downloads its approved question pack during an authorized online visit. You can then disconnect, answer questions, close and reopen the app offline, and continue. Answers and a provisional mastery estimate remain on the device; the server validates the evidence and recalculates authoritative mastery after reconnection. Because offline validation requires the correct answers in the device pack, this mode is for learning recovery, not a secure proctored examination.

Unsynced progress can be lost if the browser data or device is removed. Background sync while the browser is fully closed is browser dependent and is not claimed by this MVP.

## Tests

```powershell
cd C:\SEAL\SEAL\apps\api
python -m pytest tests -q
cd C:\SEAL\SEAL
npm test
npm run build
node tests/e2e.mjs
node tests/offline-assessment-e2e.mjs
node tests/offline-mastery-e2e.mjs
node tests/visual-mobile.mjs
```

The E2E scripts need Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`, the API at port 8765, and `npm run preview -w apps/web` at port 4173. They save screenshots in `artifacts/`. Optional real parser tests use `python tests/docling-integration.py` or `python tests/paddleocr-integration.py` from an environment with the corresponding pinned dependencies and downloaded models. The PDFs in `curriculum/fixtures/` are original synthetic fixtures, not official content.

For the administrator UI smoke test, create an administrator first, then set `RELEARN_ADMIN_USERNAME` and `RELEARN_ADMIN_PASSWORD` and run `node tests/admin-e2e.mjs`. The test uploads `curriculum/fixtures/synthetic-math.pdf` and creates a draft curriculum version.

## Demonstration flow

Log into `demo_a` and `demo_b` to compare different algorithm-generated journeys. Open a recovery lesson, answer one question correctly and another incorrectly to see Seal's feedback. Download a lesson, disconnect, complete a question, reopen offline, then reconnect and watch the event sync. As administrator, upload a mathematics PDF, inspect its page evidence, review draft skills, add questions and a lesson, and publish the version.

## Educational and deployment limits

The Bayesian parameters and planner scores are demonstration heuristics, not validated educational standards. The planner is greedy and does not guarantee global optimality. Detailed remaining gaps and test results are in [docs/PROGRESS.md](docs/PROGRESS.md). Do not use the readiness report as an official grade-placement decision.
