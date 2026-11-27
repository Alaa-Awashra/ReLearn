# Third-party notices

ReLearn's original source, synthetic lessons, and Seal artwork were created for this project. Dependencies remain under their own licenses. Exact resolved JavaScript versions are in `package-lock.json`; pinned Python versions are in `apps/api/requirements.txt`. No third-party repository source was copied into this project.

| Project | Repository | License | Integration |
|---|---|---|---|
| NetworkX 3.4.2 | https://github.com/networkx/networkx | BSD-3-Clause | Installed; graph traversal and cycle checks |
| SymPy 1.13.3 | https://github.com/sympy/sympy | BSD-3-Clause | Pinned for future symbolic checks; current arithmetic checker uses bounded Python AST evaluation |
| React Flow (`@xyflow/react`) | https://github.com/xyflow/xyflow | MIT | Installed; student knowledge map |
| Dexie.js | https://github.com/dexie/Dexie.js | Apache-2.0 | Installed; IndexedDB packs and event queue |
| Vite PWA | https://github.com/vite-pwa/vite-plugin-pwa | MIT | Installed; PWA shell |
| Workbox | https://github.com/GoogleChrome/workbox | MIT | Indirect dependency; service worker generation |
| IBM Plex Sans Arabic | https://github.com/IBM/plex | OFL-1.1 | Bundled offline through `@fontsource` |
| pgvector | https://github.com/pgvector/pgvector | PostgreSQL License | Docker image includes extension; vector retrieval is not enabled |
| Docling 2.154.0 | https://github.com/docling-project/docling | MIT | Optional page-aware structured parser adapter; installed and tested in isolated Windows CPU environment against original synthetic Arabic PDF; no source copied or modified |
| PaddleOCR 3.7.0 / PaddlePaddle 3.2.2 | https://github.com/PaddlePaddle/PaddleOCR | Apache-2.0 | Optional Arabic OCR fallback for sparse pages; tested on original synthetic Arabic image-only PDF in isolated Windows CPU runtime; 3.3.1 failed with upstream oneDNN inference error; no source copied or modified |
| Microsoft GraphRAG | https://github.com/microsoft/graphrag | MIT | Architectural reference only |
| pyBKT | https://github.com/CAHLR/pyBKT | MIT | Bayesian tracing reference; online update implemented locally |
| pyKT | https://github.com/pykt-team/pykt-toolkit | MIT | Research reference only |
| RxDB | https://github.com/pubkey/rxdb | Apache-2.0 | Offline replication reference only |
| MathLive | https://github.com/arnog/mathlive | MIT | Evaluated, not integrated |
| KaTeX | https://github.com/KaTeX/KaTeX | MIT | Evaluated, not integrated |

License and attribution terms remain with each installed package. Keep this file and dependency license files when redistributing builds. No official Palestinian textbook files are included in this repository.
