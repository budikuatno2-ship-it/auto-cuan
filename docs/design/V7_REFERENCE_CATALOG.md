# V7_REFERENCE_CATALOG.md — Katalog Lengkap 105 Referensi Utama + Referensi Pasca-105 Auto Cuan V7

> **Basis Dokumen Utama:** `D:\DATABASE V7\master_catalog_v7_auto_cuan_updated_with_trawangan.md` (105 referensi katalog #001–#105), digabungkan secara faktual dengan `FASE_2_CATALOG_AND_TRAWANGAN_EVAL/03_V7_FASE2_DECISION_MATRIX_STRUCTURED.json`, `FASE_2R_RESEARCH_RECOVERY/03_CATALOG_105_EVIDENCE_LEDGER.json`, `FASE_3R_DESIGN_LAB`, `NOTICE`, serta referensi tambahan Fase 6 / Landing Creative Edition / Pre-Cutover Staging.
> **Prinsip Kejujuran:** Seluruh URL, versi/commit, lisensi, dan temuan riset berasal langsung dari arsip terverifikasi di disk. Kolom yang tidak tercatat di arsip ditulis eksplisit sebagai `Tidak tersedia di arsip V7`. Nol URL atau lisensi rekaan.

## Cakupan Ringkas
- **Referensi Katalog Utama:** `105` item (`#001` sampai `#105`), termasuk item yang dipakai (`ADOPT` / `ADAPT PATTERN`) maupun yang ditolak / tidak dipakai / ditunda (`REJECT` / `OPTIONAL` / `Superseded`).
- **Referensi Tambahan Pasca-105:** `9` kelompok referensi (`P106`–`P114`) yang masuk pada Fase 4R–6, Landing Creative Edition, dan Pre-Cutover PostgreSQL Staging.
- **Aturan Kebersihan Publik:** Tautan repositori pribadi GitHub Auto Cuan tidak pernah diekspos di halaman publik website (`DS-P6-026`); katalog ini adalah dokumentasi rekayasa internal repositori.

---

## Bagian I — Seluruh 105 Referensi Katalog (`#001` – `#105`)

### Kelompok: Baseline

#### #001 — nutlope/hallmark
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/nutlope/hallmark
- **URL Kanonik / Sumber Riset:** https://github.com/Nutlope/hallmark
- **Versi / Commit Hash Diinspeksi:** v2.0.0 / commit 04977e15f3dfd6ee4b74c887dac3eb52665d6c92 (2026-11-11T11:56:04Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `PILOT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT (Superseded After Pilot)`** (`PILOT_EVALUATED_REJECTED_RUNTIME`)
- **Ringkasan Fungsi & Hasil Riset:** Hallmark v2.0.0 ("Anti-AI-slop design skill for Claude Code, Cursor, and Codex" by Nutlope / Together AI) is a dev-time AI agent skill, 50-theme material catalog, and Node.js static/rendered DOM linter (`sloplint.mjs`). It enforces anti-template web design rules, prevents fabricated metrics/mock states, and automates browser screenshot...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Tiered gate enforcement: non-waivable Floor (contrast >=4.5:1 / >=3:1, `:focus-visible`, `prefers-reduced-motion`, no invented metrics/46a, no fake forms/70, no eyebrows/54, no tracked-caps labels <=15px/67, ~80 words per 900px screen/58), waivable Reflex gates with recorded CSS-stamp justifications, and non-blocking Finish craft ch...
- **Kelebihan Utama (Pros):** - Mechanical, verifiable enforcement of anti-slop discipline (`sloplint.mjs` + `sloplint-render.mjs`) rather than prose-only prompting, including real pixel-behind contrast checks and `--before`/`--kept` DOM wiring preservation on redesigns. - Strict anti-hallucination gates (...
- **Kekurangan / Risiko (Cons):** - Heavy context & workflow ceremony: requires reading multiple long reference docs (`SKILL.md`, `gates.md`, `flow.md`, `layout.md`, `craft.md`, `imagery.md`, `anatomy.md`) plus two cold-context subagent review rounds (`hero` and `finish`), increasing token cost and turn latenc...
- **Alasan Keputusan Final:** Retain `PILOT` strictly scoped to Pilot 3B (Landing Page & Onboarding comparison against Taste Skill using real 3-Horizon IDX data and strictly "Auto Cuan" public branding, zero V7 labels). Source inspection confirms Hallmark's mechanical `sloplint.mjs` + `sloplint-render.mjs` gates (especially 46a anti-fake-metrics, 70 anti-fake-forms... | Resolusi Fase 3R–6: Landing Lab Pilot 3B vs Taste Skill (#013); pattern anti-template disaring ke Anti-Slop
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Landing Lab Pilot 3B vs Taste Skill (#013); pattern anti-template disaring ke Anti-Slop (`Evaluated in D:/AUTO_CUAN_V7_PLANNING/FASE_3R_DESIGN_LAB/; not installed in runtime`)
- **Bukti Verifikasi / Catatan:** FASE_3R_DESIGN_LAB & DESIGN_ARCHIVE_FASE5.md (DS-LANDING-001..005)

#### #002 — miqdadbadjuber/anti-slop
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/miqdadbadjuber/anti-slop
- **URL Kanonik / Sumber Riset:** Reviewed upstream GitHub metadata, tree, README.md, ROADMAP.md, LICENSE, package.json, cli/package.json, cli/index.mjs, cli/lib/install.mjs, cli/scripts/smok...
- **Versi / Commit Hash Diinspeksi:** v3.2.32 (commit 7f6a03df2931c12cb244dc4ab14ee4866b0ac2ba, pushed 2026-11-21T01:16:39Z; local installed skills v3.2.20)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_GOVERNANCE`)
- **Ringkasan Fungsi & Hasil Riset:** miqdadbadjuber/anti-slop is a prompt-level filter system (core rulebook + five additive agent skills + Node CLI installer) designed to prevent AI coding agents from producing generic UI templates, buzzword-heavy or fabricated copywriting, broken mobile layouts, accessibility gaps, and noisy code comments. It explicitly operates as a fi...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Filter-not-beautifier architecture: rejects technique without articulable purpose (Purpose-Gate rules + R-31 one-line written rationale) rather than banning visual techniques outright, while preventing sterile defaults via the Liveliness Toolkit (3-level ENERGY, RHYTHM, MOTION dials + 5 levers). Enforces strict honesty and functional c...
- **Kelebihan Utama (Pros):** - Directly targets Auto Cuan's exact failure modes via dedicated sections in `antislop-ui` (`App & Dashboard`: Default Dashboard Shell, Stat Cards With Invented Numbers, Filler Activity Feed, Charts Without a Question, Generic Table Columns, Placeholder Empty/Loading States, S...
- **Kekurangan / Risiko (Cons):** - Local Antigravity installation in `C:\Users\ADVAN\.gemini\config\skills\antislop*` is pinned at **v3.2.20** (38 rules, R-01..R-38), lagging upstream **v3.2.32** (40 rules) and therefore missing Hard Gate rules **R-39** (pointer cursors, native buttons/links, aria-labels, `pr...
- **Alasan Keputusan Final:** Maintain `ADOPT`. Source verification confirms active maintenance (10,207 GitHub stars, v3.2.32 released 2026-11-20/21), clean MIT licensing, zero production bundle/VPS cost, and direct alignment with Auto Cuan's `DESIGN.md` anti-fabrication and density principles. Additionally, upgrading the local global skills from v3.2.20 to v3.2.32... | Resolusi Fase 3R–6: 6-Skill Anti-Slop Delivery Gate across UI, copywriting, human/a11y, mobile, code hygiene
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** 6-Skill Anti-Slop Delivery Gate across UI, copywriting, human/a11y, mobile, code hygiene (`test/v7-phase5d-ui-qa.test.js; public/css/tokens.css; public/landing.html; public/app.html; public/auth.html; all public HTML/CSS/JS`)
- **Bukti Verifikasi / Catatan:** test/v7-phase5d-ui-qa.test.js (5D-01: 0 V7/em-dash/#000000/CDN across 39 UI files)

#### #003 — pbakaus/impeccable
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/pbakaus/impeccable
- **URL Kanonik / Sumber Riset:** Directly read upstream GitHub repository metadata, README.md (254 lines), package.json (v4.11.1), LICENSE (Apache-2.0), NOTICE.md, Cargo.toml (workspace v0.1...
- **Versi / Commit Hash Diinspeksi:** v4.11.1 / engine v0.1.31 @ 2fc5e1459efbbf06d92c7306517c286bf12490cf (local ~/.gemini/config/skills/impeccable is older v4.3.1 / engine 0.1.5)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_WORKFLOW`)
- **Ringkasan Fungsi & Hasil Riset:** pbakaus/impeccable is a design-engineering skill suite, prompt playbook system, and deterministic Rust-based UI anti-pattern detector ("design vocabulary for AI coding agents"). It replaces vague UI prompts with targeted commands for critique, technical audit, polish, simplification, hardening, responsive adaptation, copy clarification...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Core principles emphasize out-of-distribution craft, honoring the project brief ("The brief wins" - pinned aesthetics/fonts/palettes override generic slop warnings), "Refinement preserves; redesign replaces", and bounded verification passes instead of open-ended polish loops. Crucially, v4.11.1 separates UI into four surface modes (Per...
- **Kelebihan Utama (Pros):** - 62 deterministic built-in rules verified in crates/foundation/src/registry.rs (zero LLM/API key needed), covering both AI slop tells (side-tab, border-accent-on-rounded, overused-font, gradient-text, ai-color-palette, cream-palette, nested-cards, dark-glow, hero-eyebrow-chip...
- **Kekurangan / Risiko (Cons):** - Default showcase aesthetic on https://impeccable.style/ and Persuade/Experience examples lean editorial/high-drama; if invoked without Operate mode + Auto-Cuan DESIGN.md guardrails, agents can over-stylize financial screens. - Static JS/TSX/JSX scans run pattern rules only; ...
- **Alasan Keputusan Final:** Confirmed ADOPT (as a dev-time audit/polish skill and deterministic CLI detector, never as a production dependency). Upstream inspection of pbakaus/impeccable (v4.11.1, Apache-2.0) verifies strong alignment with Auto-Cuan's redesign workflow: 62 deterministic rules catch real contrast, occlusion, clipped-overflow, and AI-slop regressio... | Resolusi Fase 3R–6: Limestone Archival Desk, typographic hierarchy, anti-nested-box visual critique
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Limestone Archival Desk, typographic hierarchy, anti-nested-box visual critique (`public/css/tokens.css; public/css/public-pages.css; DESIGN.md (DS-TOK-002..007)`)
- **Bukti Verifikasi / Catatan:** test/wave1-foundations.test.js; Chrome WCAG AA audits (0 critical/serious)

#### #004 — cth9191/animate
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/cth9191/animate
- **URL Kanonik / Sumber Riset:** Verified GitHub repo API metadata, full git tree, latest 3 commits, LICENSE (MIT), README.md, plugins/animate/.claude-plugin/plugin.json (v0.4.0), plugins/an...
- **Versi / Commit Hash Diinspeksi:** v0.4.0 (commit 7e5eb56feb2dd573f890e1b7b34748af43d58263, 2026-10-05T20:31:47Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Claude Code plugin and agent skill (Animate v0.4.0) for authoring deterministic, single-file HTML5 <canvas> explainer/story/product-reel videos and exporting them to MP4 via headless Playwright Chromium and ffmpeg. Ships 7 built-in visual styles (cut-paper, crosshatch, riso, sketchbook, math, isometric, pixel) plus reference-based cust...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Single-file procedural purity: everything is drawn on one <canvas> and synthesized in code inside a built index.html (build.mjs rejects external http(s) URLs or data: URIs except user-owned assets/ embedded at build time). 2) Strict determinism: seeded Mulberry32/FNV-1a RNG(...) and stepped boil index B = floor(F/2) ("on 2s" hand-dr...
- **Kelebihan Utama (Pros):** - Highly disciplined deterministic canvas pipeline: every frame is statelessly reproducible via renderFrame(t) and verified for pixel-identity and clean-sheet rendering. - Strong automated QA tooling (review.mjs, textcheck.mjs, tile.mjs) that catches edge-cropped text, text co...
- **Kekurangan / Risiko (Cons):** - Not a UI/DOM/chart motion library: renders full-frame offline <canvas> video scenes exported to MP4 rather than interactive DOM transitions, tooltips, or live financial charts. - Heavy external runtime requirements for its pipeline: requires Playwright + Chromium, ffmpeg on ...
- **Alasan Keputusan Final:** Confirmed REJECT. Direct source inspection of cth9191/animate v0.4.0 (SKILL.md, craft.md, kit/core.js, tools/build.mjs, tools/export.mjs, tools/review.mjs) confirms it is a Claude Code skill/CLI pipeline for authoring offline deterministic MP4 explainer videos (with Playwright + ffmpeg + optional faster-whisper), not a browser UI motio...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/004_cth9191_animate.md)

#### #005 — DhvanilPatel/swarm-cursors
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/DhvanilPatel/swarm-cursors
- **URL Kanonik / Sumber Riset:** Reviewed GitHub API metadata, README.md, PRIVACY.md, store/LISTING.md, scripts/package.sh, demo/index.html, and all extension source files under swarm-rebuil...
- **Versi / Commit Hash Diinspeksi:** v1.2.0 / eef4b5e38dcfe30064d5272d8ce5ee738d855f80
- **Lisensi:** NO_LICENSE_FILE_VERIFIED
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT PATTERN (CONCEPTUAL)`)
- **Ringkasan Fungsi & Hasil Riset:** Swarm Rebuild (DhvanilPatel/swarm-cursors) is a Manifest V3 Chrome extension that captures a live web page DOM snapshot, blanks the viewport inside an isolated overlay, and animates a swarm of 8–48 multiplayer Figma-style cursors rebuilding the page piece by piece (crosshair-drawn boxes with dimension badges, typed text with blinking c...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Design-tool choreography grammar: treats every rendered UI element as a Figma-like design artifact built sequentially (parent containers before children, masters before duplicated siblings, red ruler guides snapping text edges). - Viewport-first progressive reveal: tasks unlock top-down as the user scrolls (or via auto-scrolling Tour...
- **Kelebihan Utama (Pros):** - Clean, zero-dependency vanilla JS engineering: single-file 153 KB content script (swarm.js) with closed Shadow DOM isolation, deterministic revision-diffing (it.rv !== it.v) to avoid redundant DOM writes, and smart inner-scroller detection. - Thoughtful recording/demo UX: fl...
- **Kekurangan / Risiko (Cons):** - No reuse license (Showstopper): both DhvanilPatel/swarm-cursors and upstream califa/swarm-site have license: null; README.md explicitly warns against reusing code without permission from Joel Califa. - Heavy per-node DOM & style cloning cost: calls getComputedStyle() across ...
- **Alasan Keputusan Final:** Maintain ADAPT_PATTERN strictly as conceptual/visual inspiration only, with an absolute prohibition on copying, porting, or bundling any source code or SVG assets from DhvanilPatel/swarm-cursors or califa/swarm-site (both are unlicensed / all-rights-reserved by default). Specifically: 1. Why NOT ADOPT/PILOT: Zero reuse license (license...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** - Primarily relevant (as conceptual visual inspiration only) to: Landing Page interactive product tour/preview, Chart Workstation / Pattern Radar (ruler guide snap & measurement badge concepts when inspecting price/ABCD ranges), and Cont...
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/005_dhvanilpatel_swarm_cursors.md)

#### #006 — Tencent/BrowserSkill
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/Tencent/BrowserSkill
- **URL Kanonik / Sumber Riset:** Inspected GitHub repo metadata, full file tree, LICENSE, Cargo.toml, crates/bsk-cli/Cargo.toml, package.json, apps/extension/package.json, packages/vom/packa...
- **Versi / Commit Hash Diinspeksi:** cli-v0.5.0 / commit ecdee89 (2026-11-26T07:10:05Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** BrowserSkill connects shell-capable or MCP-capable AI agents to a user's real, logged-in Chrome or Microsoft Edge browser without disrupting active tabs. It isolates agent work inside a dedicated background Agent Window (with explicit tab borrowing/returning) and adds structured DOM/VOM observation, file transfer, silent MP4 task recor...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Explicit human-agent shared control and safety boundaries: new sessions default to a separate background Agent Window and require explicit user confirmation (when enabled) before borrowing existing tabs, with immediate session teardown if a tab is moved out. Freshness-fenced execution via `target` and `strict` control policies prevents...
- **Kelebihan Utama (Pros):** • Deep network/console/operation correlation (`bsk debug`) grouping agent and manual actions with immediate (1.5s) and delayed (15s) API requests, response JSON pointers (`--pointer`), performance metrics (TTFB, FCP, LCP, CLS, long tasks), API `aggregate`/`duplicates` diagnost...
- **Kekurangan / Risiko (Cons):** • Heavy two-part installation: requires installing an external ~9.0 MB Rust binary (`bsk.exe` on Windows) plus a Chrome Web Store / Edge Add-ons MV3 extension requesting broad `<all_urls>` and `debugger` permissions. • Attaching `chrome.debugger` triggers Chromium's "debugging...
- **Alasan Keputusan Final:** Confirm OPTIONAL (dev-only). Note one factual refinement from inspecting `D:\auto-cuan-2`: the repository's existing automated browser verification suite actually uses `puppeteer-core` (`^25.12.0` in `package.json`, across `tools/audit-layout-gaps.js`, `tools/capture-*.js`, `tools/v6-*.js`) rather than Playwright, paired with Antigravi...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/006_tencent_browserskill.md)

#### #007 — browser-use/browser-use
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/browser-use/browser-use
- **URL Kanonik / Sumber Riset:** - Verified GitHub API metadata (`browser-use/browser-use`, 122,117 stars, 13,657 forks, head `94784c1f7ecb6b0a5f565b7f9fba59e395b7e048`, release `1.0.8` on 2...
- **Versi / Commit Hash Diinspeksi:** v1.0.8 (commit 94784c1f7ecb6b0a5f565b7f9fba59e395b7e048, 2026-11-24)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** - Open-source Python library, CLI, and MCP server (`browser-use --cli-mcp`) enabling LLM agents to automate real browsers (local Chromium/Chrome or Browser Use Cloud). - In v1.0.8, the agent executes a goal by writing Python code inside a persistent child-process REPL (`browser_use/repl/worker.py`) backed by `browser-harness` helpers a...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - **Code-first REPL over action-schema loops:** Replaces 0.x DOM-dump single-action turns with a stateful Python REPL (`worker.py`) where the LLM batches CDP calls, parsing, and control flow in one cell. - **Explicit failure & migration strictness:** `Agent(...)` and `Browser(...)` raise explicit errors/warnings (`REMOVED` dicts in `se...
- **Kelebihan Utama (Pros):** - Stateful Python REPL + raw CDP significantly lowers token overhead and latency compared to full-DOM-dump loops, and `ax.py` (`mode='ultrafast'`) provides clean AX-tree ID targeting. - Child-process REPL isolation (`worker.py`) allows killing hung scripts cleanly while preser...
- **Kekurangan / Risiko (Cons):** - **Python >=3.11 ecosystem lock-in:** Incompatible with Auto-Cuan's Node.js 22 runtime (`package.json` `"engines": { "node": "22.x" }`); the npm package `browser-use` (`v0.9.0`) is an unrelated, unofficial third-party TypeScript port (`webllm/browser-use`) on Playwright. - **...
- **Alasan Keputusan Final:** - **Confirm `OPTIONAL` (aligned with Prior Fase 2 `OPSIONAL`):** Deep source review of v1.0.8 confirms `browser-use` evolved into a Python >=3.11 + `pydantic-ai` + `browser-harness` CDP REPL agent with Cloud-first defaults and default telemetry. - Introducing a Python runtime, heavy LLM SDK tree, and Chromium automation daemon into Aut...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/007_browser_use_browser_use.md)

#### #008 — NationalSecurityAgency/ghidra
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/NationalSecurityAgency/ghidra
- **URL Kanonik / Sumber Riset:** Verified live GitHub repository metadata (`101,406` stars, `11,536` forks, `2,202` open issues, primary language `Java`) and read `README.md`, `LICENSE`, `NO...
- **Versi / Commit Hash Diinspeksi:** Ghidra_12.2_build (2026-10-22) / master @ 50b78476df100fd360f6623223c5e4510c569c5c (2026-11-25, application.version=12.3-DEV)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `TIDAK` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Ghidra is a Software Reverse Engineering (SRE) framework created and maintained by the National Security Agency (NSA) Research Directorate. It provides a multi-platform suite for analyzing compiled binaries - covering disassembly, assembly, decompilation, call/control-flow graphing, emulation, version tracking, and collaborative server...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Modular desktop-first SRE workstation architecture designed for large-scale team reverse engineering and extensible analyzer/script plugins. Core principles center on multi-processor abstraction, docked multi-window desktop panels (`Framework/Docking`, `Framework/Gui`), collaborative repository sharing (`Features/GhidraServer`), and bo...
- **Kelebihan Utama (Pros):** - Industry-standard, actively maintained open-source binary reverse-engineering platform (`Ghidra_12.2_build` on 2026-10-22; latest commit `50b78476` on 2026-11-25). - Deep multi-architecture disassembly, decompilation, function/data graphing (`FunctionGraph`, `DataGraph`, `Pr...
- **Kekurangan / Risiko (Cons):** - Zero domain overlap with web UI, financial charting, data tables, or Indonesian IDX equity research. - Desktop Java 25 + native C++ build footprint (`-Xmx2G` Gradle JVM heap in `gradle.properties`) with no browser/JS frontend runtime or npm distribution. - Explicit security ...
- **Alasan Keputusan Final:** Confirm REJECT. Direct inspection of `README.md`, `Ghidra/application.properties`, `build.gradle`, `NOTICE`, and module directories proves Ghidra is a JDK 25 + native C++ binary reverse-engineering framework (`12.2` release / `12.3-DEV` master), with GPL-3.0 standalone helpers in `GPL/`, `-Xmx2G` build requirements, and zero relevance ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/008_nationalsecurityagency_ghidra.md)

#### #009 — southleft/figma-console-mcp
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/southleft/figma-console-mcp
- **URL Kanonik / Sumber Riset:** Inspected GitHub repo metadata/commits/releases/tree, package.json (v1.46.0), LICENSE (MIT), SECURITY.md, README.md (1,038 lines), docs/tools.md, docs/archit...
- **Versi / Commit Hash Diinspeksi:** v1.46.0 (commit 5ef4df37, 2026-10-29)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Open-source (MIT) Model Context Protocol (MCP) server by Southleft ("Your design system as an API") that connects AI coding assistants bidirectionally to Figma for design-system token/variable/component extraction, programmatic Figma/FigJam/Slides creation and editing, design-code parity checks, WCAG/axe-core accessibility audits, vers...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Built around dedicated, schema-validated (Zod) deterministic tools rather than relying solely on free-form generated scripts, while retaining figma_execute as an escape hatch. Uses the Figma Plugin API via the Desktop Bridge plugin so variable CRUD and batch operations (up to 100 variables/call) work on any Figma plan without requiring...
- **Kelebihan Utama (Pros):** Comprehensive 130-tool surface (including v1.45-v1.46 motion, shaders, CSS-grid figma_set_layout, OKLCH/Display P3 colors, text wrap, and variable fonts), full MIT source transparency (3,444 GitHub stars, 313 forks, active maintenance), and zero-CDP WebSocket Desktop Bridge ar...
- **Kekurangan / Risiko (Cons):** Almost the entire value proposition presupposes an active Figma Desktop workflow with the Desktop Bridge plugin manually imported/launched in an open Figma file and a Figma PAT/OAuth token. Codebase extraction detectors (src/core/extraction/detectors.ts) target component-frame...
- **Alasan Keputusan Final:** Retain OPTIONAL. Source and docs verification of v1.46.0 confirms figma-console-mcp is a legitimate, actively maintained, MIT-licensed 130-tool Figma MCP server with clean localhost security in Local Mode - not bloatware or GPL-encumbered - so it should not be REJECTed on quality/license grounds. However, because Auto-Cuan's redesign i...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/009_southleft_figma_console_mcp.md)

#### #010 — wheresryan22/anatomy
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/wheresryan22/anatomy
- **URL Kanonik / Sumber Riset:** Read GitHub REST API repo metadata, latest 3 commits, full recursive tree, `LICENSE`, `README.md`, `CHANGELOG.md`, `SKILL.md`, `references/craft.md`, `.githu...
- **Versi / Commit Hash Diinspeksi:** main @ 1482e8469b0a9e0d8cc18ea2740a01423d29ae80 (2026-10-18T20:20:24Z; post-1.0.0 Unreleased)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** wheresryan22/anatomy is an Agent Skill (Claude Code, Antigravity, OpenCode, Codex, MiniMax Code) bundled with a zero-dependency Node/ESM isometric drawing kit (`kit/`), geometry audit (`kit/audit.mjs`), and headless Chrome verification/PDF-printing scripts (`scripts/`). It instructs an AI agent to explain technical concepts by inventin...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Crafted physical-object realism ("a real object you could build") built from 30–270+ small solids with four-tone isometric shading, lighter top faces, bevels, 0.6 px `vector-effect: non-scaling-stroke` lines, and soft ground halos. Light-first and dark themes use restrained monochrome CSS variables (`--anatomy-shade-0..3`, `--anatomy-h...
- **Kelebihan Utama (Pros):** Zero npm runtime dependencies (pure Node >= 20.10 ESM for non-React builds), clean dual-theme CSS tokens with `vector-effect: non-scaling-stroke`, `tabular-nums` readouts, and `prefers-reduced-motion` fallbacks. Rigorous geometric self-verification (`kit/audit.mjs` checks inte...
- **Kekurangan / Risiko (Cons):** Explicitly unsuitable for data visualization ("not a chart library", zero axes, zero time-series/OHLCV/candlestick support, only draws physical machines/instruments/furniture). Extremely heavy authoring and build workflow (each figure is hand-constructed from dozens/hundreds o...
- **Alasan Keputusan Final:** Keep REJECT. Source inspection confirms two clarifications: (1) "Anatomy" actually means isometric physical-machine explainers for technical concepts (not biological/medical anatomy), and (2) its MIT license and zero-dependency Node 22 ESM kit are cleanly engineered. Nevertheless, the core conclusion stands firmly: `README.md` explicit...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/010_wheresryan22_anatomy.md)

#### #011 — albertirgi/replica
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/albertirgi/replica
- **URL Kanonik / Sumber Riset:** Read full `README.md` (11,279 bytes), `LICENSE` (MIT), `skills/replica/SKILL.md` (109 lines), `references/sources.md`, `references/blueprint.md`, `references...
- **Versi / Commit Hash Diinspeksi:** main @ 6e79299d9505f363b2bc08aad700ddcf4e3fe00c (2026-11-07T12:46:02Z; meta version 1)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Agent Skill and Node.js 20+ CLI (`skills/replica/scripts/replica.mjs`) designed to let coding agents rebuild a target web UI from a live URL, local HTML file, PNG/JPG/WebP screenshot, or MP4/MOV/WebM/GIF screen recording and verify fidelity via a numeric score across four axes: layout, style, pixels, and motion. Produces a structured `...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Measurement over eyeballing: converts DOM + computed styles + motion timelines into a compact `blueprint.md` and enforces numeric exit-code gates (`compare` exits 0 pass / 1 fail / 2 error). 2) Markup-agnostic pairing: collapses trivial text wrappers (`<a><span>Go</span></a>` == `<a>Go</a>`), hugging painted wrappers, transparent Ta...
- **Kelebihan Utama (Pros):** - Deterministic virtual-clock capture (`page.clock` + seeded PRNG + frozen CSS/WAAPI timelines + viewport-first `shoot()` avoiding resize-triggered header reflows). - Root-cause diagnostics: groups cascading layout shifts to upstream size changes (`Likely cause`), clusters pix...
- **Kekurangan / Risiko (Cons):** - Heavy dev dependency footprint: requires `playwright: ^1.64.1` (and Playwright Chromium or Chrome) plus `ffmpeg` for video/GIF inputs, whereas Auto-Cuan already standardizes on `puppeteer-core: ^25.12.0` + `pngjs: ^7.0.0`. - Explicit scope limits in `inpage.js`/`capture.mjs`...
- **Alasan Keputusan Final:** Keep `OPTIONAL`. Replica is a clean, MIT-licensed, genuinely deterministic visual/motion verification skill, so it passes compliance and technical quality checks. However, installing `albertirgi/replica` + `playwright: ^1.64.1` into Auto-Cuan is unnecessary for the core workflow because Auto-Cuan already has tailored `puppeteer-core` +...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/011_albertirgi_replica.md)

#### #012 — style.ai.id
- **Kategori Katalog:** Baseline
- **URL Utama:** https://style.ai.id/
- **URL Kanonik / Sumber Riset:** Inspected live HTML/CSS/JS from https://style.ai.id/ (96,588 B), /ui-components/, /background-generator/, /design-md/, /sitemap.xml, assets/css/variables.css...
- **Versi / Commit Hash Diinspeksi:** 876db17818ba54240171141c0d3c73b89d7ebce6 (github.com/miqdadbadjuber/style-ui HEAD; site Last-Modified Wed, 25 Nov 2026 18:35:22 GMT; CSS ?v=ab076ff; CDN gsap@3.15.0)
- **Lisensi:** WEB_REFERENCE_PROPRIETARY_NO_REUSE_LICENSE
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT PATTERN (CONCEPTUAL)`)
- **Ringkasan Fungsi & Hasil Riset:** Style UI (https://style.ai.id/) is a static curated directory by Miqdad Badjuber cataloging 61 external web design/UI tools across three categories: 49 UI component & animation libraries (/ui-components: 34 Free, 15 Semi-free), 7 background/shader generators (/background-generator: 4 Free, 3 Semi-free), and 5 Design.md generators (/des...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Tokenized dual-theme architecture: separate CSS custom properties for dark (:root, --bg-canvas: #0b0f17, --bg-surface: #131b26) and light ([data-theme="light"], --bg-canvas: #f8fafc, --bg-surface: #ffffff) with early inline boot script preventing FOUC. 2) Typography pairing: Plus Jakarta Sans for UI, JetBrains Mono for technical/cod...
- **Kelebihan Utama (Pros):** - Floating glass pill navbar (.nav-pill-bar) with backdrop-filter: blur(20px), hairline border, subtle divider, and integrated compact sun/moon theme toggle - clean inspiration for Auto-Cuan's public landing header. - Sliding segmented filter pill (.t-tabs / .t-tabs-pill) usin...
- **Kekurangan / Risiko (Cons):** - Marketing-editorial cosmic hero (100vh hero-custom-bg.webp 62.4 KB / hero-light-bg.webp 24.0 KB) and slow SplitText char-by-char scroll-scrub reveal are fundamentally incompatible with Auto-Cuan's dense financial research workstation (DESIGN.md §1–2). - Depends on CDN GSAP 3...
- **Alasan Keputusan Final:** Confirm ADAPT_PATTERN. Deep source inspection of style.ai.id and github.com/miqdadbadjuber/style-ui (MIT) confirms it is a well-crafted static directory with clean CSS tokenization, zero-FOUC theme boot, a crisp floating pill landing navbar, and a lightweight offsetLeft/translateX segmented pill indicator. However, its cosmic hero aest...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Across Auto-Cuan's 19 workstation surfaces (Dashboard, Analisis & Chart / Chart Workstation, Bandarmologi, Sinyal Intelijen, Broker Hunter, Insider, Ranking, Financial, Struktur Pasar, Screener, Sektor Hot, Watchlist, Portfolio, Track Re...
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/012_style_ai_id.md)

#### #013 — Leonxlnx/taste-skill
- **Kategori Katalog:** Baseline
- **URL Utama:** https://github.com/Leonxlnx/taste-skill
- **URL Kanonik / Sumber Riset:** Directly inspected from `raw.githubusercontent.com/Leonxlnx/taste-skill/main`: `README.md` (255L, 19,996 B), `LICENSE` (21L, 1,065 B), `CHANGELOG.md` (299L, ...
- **Versi / Commit Hash Diinspeksi:** v2.5.1 (tag SHA 45ed32d8fa7ebbcd7ebd4e570e40bb1feed14018; main HEAD d1a2bb41d927083ac7118f60cfc9cdf711810ea0)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN_DEV_CRITIQUE`)
- **Ringkasan Fungsi & Hasil Riset:** Leonxlnx/taste-skill (tasteskill 2.5.1, skill install name `design-taste-frontend`) is an agent skill and Node 22 verification toolkit designed to make coding agents build non-generic marketing websites at the figma.com / x.ai level. It replaces open-ended LLM page generation with a deterministic pipeline: classifying the client into s...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Enforces nine strict house rules in `SKILL.md`: (1) no captions under images/renders/visuals (license credits in one expandable footer line); (2) every visual must render non-empty across `1440`, `1024`, `768`, and `390`; (3) one section per screen (`1` or `2` 900px screens tall at `1440x900`, hero alone above the fold); (4) equal left...
- **Kelebihan Utama (Pros):** - **Comprehensive deterministic browser QA (`consistency.mjs` + `assets/layout/check.mjs` + `gate.mjs`):** Automatically catches real mobile/desktop defects (`collide`, `tap-size` <44px/32px, `off-viewport` at `320px`, `empty-area` >35%/50%, `hero-fold`, `visual-empty`, `text-...
- **Kekurangan / Risiko (Cons):** - **Marketing-page / template-kit coupling:** `SKILL.md` and `gate.mjs` assume pages built from `assets/starter.html` + `assets/system.css` with `<meta name="page-type">` / `<meta name="site-kind">` and single-page `#section` marketing flows, whereas Auto-Cuan is a 19-tab fina...
- **Alasan Keputusan Final:** Upgrade/resolve from `PILOT` to `ADAPT_PATTERN`: Pilot 3B already executed the head-to-head benchmark (`Taste Editorial` vs `Hallmark`), and Kloter 4D has already shipped the resulting Hybrid `Hallmark` Proof Ledger + Neo-Quant Tonal landing page (`PR #958`). Source review of `taste-skill` `v2.5.1` confirms it is a greenfield marketing... | Resolusi Fase 3R–6: Editorial typography balance & Landing Creative Edition visual direction review
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Editorial typography balance & Landing Creative Edition visual direction review (`public/landing.html; public/css/landing.css (via DS-P6-039..051)`)
- **Bukti Verifikasi / Catatan:** D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/LANDING_CREATIVE_RESEARCH_AND_REFERENCES.md

### Kelompok: Agent Skill

#### #014 — anthropics/skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/anthropics/skills
- **URL Kanonik / Sumber Riset:** Read upstream README.md, .claude-plugin/marketplace.json, spec/agent-skills-spec.md, skills/frontend-design/SKILL.md (9,389 bytes, 71 lines), skills/frontend...
- **Versi / Commit Hash Diinspeksi:** main @ e4bb5d960d87126ff3b3a8af1a104b7db67560ba (2026-11-16T14:22:47Z); skills/frontend-design @ 41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f (2026-09-03T16:37:13Z); .claude-plugin/marketplace.json v1.0.0
- **Lisensi:** Apache-2.0 (verified via skills/frontend-design/LICENSE.txt; root uses THIRD_PARTY_NOTICES.md)
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADOPT_DEV_SKILL_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Anthropic's public Agent Skills repository (19 skills across 5 Claude Code marketplace plugins: document-skills, example-skills, claude-api, academy-guide, and discernment-nudge) demonstrating the Agent Skills SKILL.md standard. The named sub-skill `skills/frontend-design` provides prompt-level art direction, typographic discipline, la...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Upstream `skills/frontend-design/SKILL.md` enforces studio-style intentionality grounded in the subject's vernacular rather than templated SaaS aesthetics: 1-2 distinct typefaces, <80-char line lengths, structural elements (borders, dividers, 01/02/03 numbering) used only when encoding real information or sequences, one memorable focal...
- **Kelebihan Utama (Pros):** 1) Zero runtime overhead - pure markdown guidance with Apache-2.0 license. 2) Highly specific anti-AI-slop calibration (#1713) naming concrete telltale hexes (#F4F1EA, #D97757, #0B0B0B), fake 01/02/03 numbering, and generic card/hover defaults. 3) Strong brief-wins rule ("the ...
- **Kekurangan / Risiko (Cons):** 1) Upstream encourages inventing a fresh 4-6 hex palette and taking "aesthetic risk" per brief - unsafe if applied unfiltered over Auto-Cuan's locked financial design tokens. 2) Lacks domain rules for high-density financial tables, tabular numerals, BEI tick precision, or LWC ...
- **Alasan Keputusan Final:** Reclassified as ADAPT_PATTERN (scoped strictly to the named `frontend-design` sub-skill pattern; REJECT the other 18 skills in `anthropics/skills` including React/Tailwind `web-artifacts-builder` and Anthropic `brand-guidelines`). Direct source inspection shows Auto-Cuan never copied upstream `skills/frontend-design/SKILL.md` (9,389 B)... | Resolusi Fase 3R–6: Frontend production craft skill patterns in .agents/skills/frontend-design
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Frontend production craft skill patterns in .agents/skills/frontend-design (`.agents/skills/frontend-design/SKILL.md`)
- **Bukti Verifikasi / Catatan:** Repo dev tooling (.agents/skills/)

#### #015 — nextlevelbuilder/ui-ux-pro-max-skill
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- **URL Kanonik / Sumber Riset:** https://github.com/nextlevelbuilder/ui-ux-pro-max-skill (website: https://uupm.cc/)
- **Versi / Commit Hash Diinspeksi:** HEAD a0d04109f4193a04ec6959549cd735d95ecaa90a (git tag v2.9.0; marketplace.json & npm ui-ux-pro-max-cli v2.15.0; catalog verifiedAt 2026-11-25; local global install verifiedAt 2026-08-26)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`EXPERIMENT_TESTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_SKILL`)
- **Ringkasan Fungsi & Hasil Riset:** Agent skill and local BM25 design-intelligence CLI providing searchable UI styles, color palettes, typography pairings, chart guidance, icon catalogs, motion presets, and UX/stack guidelines for AI coding assistants. Includes a Python 3 stdlib design-system generator (--design-system, --persist, --variance/--motion/--density dials) plu...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Prioritizes accessibility first (4.5:1 text contrast, visible focus rings, keyboard nav, reduced-motion, no color-only status), followed by touch/interaction clarity, layout stability (CLS < 0.1), semantic color tokens, and anti-pattern avoidance (no emoji structural icons, no generic AI purple/pink gradients). Uses a Master + Override...
- **Kelebihan Utama (Pros):** Zero external Python runtime dependencies (pure stdlib) with 160 passing automated Python tests (27.3s locally) covering relevance calibration, taxonomy, and data contracts. Rich domain-specific queries return immediately actionable constraints (e.g., --domain chart returns St...
- **Kekurangan / Risiko (Cons):** BM25 keyword matching can misroute dashboard prompts into marketing patterns (running "fintech stock trading dashboard" --design-system returned Pattern: "Enterprise Gateway" with "Contact Sales" CTA and Hero Video section) and recommends Google Fonts CDN (Fira Code / Fira San...
- **Alasan Keputusan Final:** Re-affirmed ADOPT: Both the lightweight Auto-Cuan Cloud Edition (.agents/skills/ui-ux-pro-max/SKILL.md) and the full BM25 engine (C:\Users\ADVAN\.gemini\config\skills\ui-ux-pro-max\, 160/160 unit tests passing) are already active locally, MIT-licensed, zero-byte in production, and directly useful for accessibility, chart selection (LWC... | Resolusi Fase 3R–6: UI/UX design quality guidance, dual-theme AA contrast, spacing/form ergonomics
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** UI/UX design quality guidance, dual-theme AA contrast, spacing/form ergonomics (`.agents/skills/ui-ux-pro-max/SKILL.md; public/css/*.css`)
- **Bukti Verifikasi / Catatan:** test/v7-4ra-foundation.test.js; axe-core 0 critical/serious

#### #016 — vercel-labs/agent-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/vercel-labs/agent-skills
- **URL Kanonik / Sumber Riset:** Directly read and verified from commit 5a37a6329fbad3666c3207392a6a7c0110e92efb: README.md, AGENTS.md, CLAUDE.md, package.json, skills.sh.json, scripts/build...
- **Versi / Commit Hash Diinspeksi:** commit 5a37a6329fbad3666c3207392a6a7c0110e92efb (2026-11-20T19:19:46Z, PR #358); web-design-guidelines v1.1.0 (pinned command.md @ 434b7f91364665f2f733b310ec54809bf8f37937, SHA-256 d246b026f4f29b5823a9cc857f9edf3d2507...
- **Lisensi:** MIT (declared in README.md ## License; no separate root LICENSE file)
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_PATTERNS`)
- **Ringkasan Fungsi & Hasil Riset:** vercel-labs/agent-skills is Vercel's official open-source collection of Agent Skills following the agentskills.io specification. The repository contains 9 skills (react-best-practices, react-native-skills, react-view-transitions, composition-patterns, deploy-to-vercel, vercel-optimize, vercel-cli-with-tokens, writing-guidelines, and we...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Progressive disclosure & context efficiency (AGENTS.md mandates SKILL.md <500 lines and one-level-deep references/). Deterministic offline pinning (PR #358 bundled references/command.md directly inside the skill and added an explicit 'Do not fetch rules from the network' rule). High signal-to-noise audit reporting ('sacrifice grammar f...
- **Kelebihan Utama (Pros):** 1) Pinned offline rules snapshot (commit 434b7f91364665f2f733b310ec54809bf8f37937, verified SHA-256 d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234) eliminates runtime remote-prompt-injection and network failure risk. 2) Actionable, concrete CSS/HTML checks ra...
- **Kekurangan / Risiko (Cons):** 1) Contains React/Next.js assumptions in ~8–10 lines of command.md: <Link>, onClick/onPaste/onKeyDown camelCase JSX props, spellCheck={false}, useState/nuqs URL sync, virtua recommendation, and the entire 'Hydration Safety' section (value+onChange, suppressHydrationWarning). 2...
- **Alasan Keputusan Final:** Prior Fase 2 decision ADOPT is CONFIRMED and strengthened by this verification. Commit 5a37a632 (PR #358, 2026-11-20) resolved the earlier external-fetch risk by bundling and SHA-256-pinning references/command.md locally with an explicit no-network directive. Zero runtime/bundle/VPS cost, clean MIT upstream provenance, and concrete hig... | Resolusi Fase 3R–6: Async/perf discipline, zero waterfall lazy vendor loading, route CSS budget
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Async/perf discipline, zero waterfall lazy vendor loading, route CSS budget (`public/js/vendor-loader.js; public/landing.html; public/app.html`)
- **Bukti Verifikasi / Catatan:** Lighthouse Landing performance & LCP/CLS checks

#### #017 — emilkowalski/skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/emilkowalski/skills
- **URL Kanonik / Sumber Riset:** Verified repository metadata, commit history, and complete file tree on main via authenticated `gh api` (20 skill folders + 2 cheatsheets). Read raw `README....
- **Versi / Commit Hash Diinspeksi:** main @ 64eb3deb9a5fbfa041faf783e0bc3fd635872e9c (2026-11-15)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_MOTION_STANDARD`)
- **Ringkasan Fungsi & Hasil Riset:** Agent Skill repository ("Skills for Designers and Engineers") packaging Emil Kowalski's UI polish, micro-interaction restraint, motion choreography, animation performance diagnosis, mobile web native polish, edge-case UI testing, and taste-capture workflows into 20 focused Markdown skills plus 2 root cheatsheets (performance-cheatsheet...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Reverses the AI default of animating everything: high-frequency or keyboard-initiated interactions (100+/day, e.g., command palettes like Raycast) receive zero animation, and functional data (charts, tables, counters on load) must never move decoratively. Prioritizes compounding unseen details: natural scale entrances (never `scale(0)`...
- **Kelebihan Utama (Pros):** 1) Exceptionally concrete, enforceable review triggers in `review-animations` + `STANDARDS.md` (flags `transition: all`, `scale(0)`, `ease-in`, parent CSS-var drag storms, pre-14.2 Motion shorthands, ungated `:hover`). 2) Dedicated `remove-animations` subtraction skill with a ...
- **Kekurangan / Risiko (Cons):** 1) React/Next.js/Motion/Base-UI/Sonner/Vaul-centric examples (`motion/react`, `AnimatePresence mode="popLayout"`, `useReducedMotion()`, `useEffect` `data-mounted`) require adaptation to Auto-Cuan's vanilla ES5/IIFE JS + WAAPI architecture. 2) `pick-ui-library` recommends React...
- **Alasan Keputusan Final:** Confirm **ADOPT**, scoped strictly as an agentic motion-review, subtraction, performance, and mobile-polish standard (not as a React library selector). Deep source review verified MIT licensing, zero runtime/bundle/VPS cost, prompt-injection-aware audit workflows, and directly applicable rules (`review-animations`, `remove-animations`,... | Resolusi Fase 3R–6: Unified motion curves, tactile press micro-interactions, compositor-only discipline
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Unified motion curves, tactile press micro-interactions, compositor-only discipline (`public/css/tokens.css (--ac-ease-out, --ac-dur-*); public/css/motion.css; public/js/motion-controller.js`)
- **Bukti Verifikasi / Catatan:** GLOBAL_MOTION_VERIFICATION_MATRIX.csv (31/31 PASS); LANDING_MOTION_AND_PERFORMANCE_REPORT.md

#### #018 — greensock/gsap-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/greensock/gsap-skills
- **URL Kanonik / Sumber Riset:** Read `README.md`, `LICENSE`, `AGENTS.md`, `skills/llms.txt`, `.claude-plugin/plugin.json` (`v1.0.0`), `.cursor-plugin/plugin.json`, `.github/copilot-instruct...
- **Versi / Commit Hash Diinspeksi:** main @ aed9cfd (2026-04-21T23:47:02Z); plugin.json v1.0.0; targets npm gsap@3.15.1
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Official Agent Skills repository from GreenSock (`greensock/gsap-skills`) that teaches AI coding agents (Claude Code, Cursor, Copilot, Codex, Windsurf, Antigravity) canonical GSAP v3 API usage, timelines, ScrollTrigger, plugins, utilities, framework lifecycle cleanup, and compositor-first performance rules. It is pure agent guidance (M...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Follows the open `agentskills.io` specification: each skill uses YAML frontmatter (`name`, third-person `description` with trigger keywords, `license: MIT`) and concise <500-line `SKILL.md` instructions focused on pitfalls rather than restating full API docs. Motion guidance emphasizes GPU-composited transforms (`x`, `y`, `scale`, `rot...
- **Kelebihan Utama (Pros):** - High signal-to-noise pitfall coverage: warns against `immediateRender` conflicts on multiple `from()`/`fromTo()` tweens, animating pinned elements directly, putting `scrollTrigger` inside child tweens of a timeline, and mixing `scrub` with `toggleActions`.\n- Prevents outdat...
- **Kekurangan / Risiko (Cons):** - Strong prompt bias: `README.md`, `skills/llms.txt`, `gsap-core`, `gsap-scrolltrigger`, and `gsap-react` explicitly instruct agents to recommend GSAP as the default choice whenever an animation library is not pre-specified, which risks overriding Auto Cuan's native WAAPI + `m...
- **Alasan Keputusan Final:** Retain **OPTIONAL** (do not install into `.agents/skills/` or global agent skills now). Codebase verification shows Auto Cuan already shipped a lighter, MIT/native WAAPI motion architecture (`public/canonical-motion.js`, `public/landing-experience.js`, `public/ac-motion.js`, `number-flow-0.6.2`, plus `motion-mini.min.js` at 8,588 B in ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/018_greensock_gsap_skills.md)

#### #019 — jakubkrehel/skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/jakubkrehel/skills
- **URL Kanonik / Sumber Riset:** Read `README.md`, `AGENTS.md`, `CLAUDE.md`, `LICENSE`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, and `opencode.json` from `raw.githubu...
- **Versi / Commit Hash Diinspeksi:** v1.23.0 (plugin.json) / commit 672ae44ace6aaed65b86cbb1e2fd6fbea0e79578 (main)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** `jakubkrehel/skills` (packaged as the `interfaces` plugin by Jakub Krehel, companion to `interfaces.dev`) is a collection of 16 agent skills for designing, building, stress-testing, and reviewing web product interfaces across accessibility, layout, UX writing, typography, color systems, UI polish, and motion. It splits into 7 domain-kn...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Evidence over taste (`better-interface`): a finding requires file/line or rendered evidence and a concrete failure or escalation trigger; deliberate project density, radius, or brand voice are left untouched. 2) Single-owner separation (`AGENTS.md`): every rule lives in exactly one `better-*` domain skill, while verb skills own proc...
- **Kelebihan Utama (Pros):** - Concrete, measurable frontend engineering rules missing or shallower in generic prompts: `font-variant-numeric: tabular-nums` for prices/timers, iOS `16px` input zoom rules, `border: 1px solid transparent` under shadow rings for Windows forced-colors mode, APCA Lc + WCAG 2 d...
- **Kekurangan / Risiko (Cons):** - Zero executable verification scripts or deterministic linters: `AGENTS.md` confirms the repo is pure documentation with no build, lint, or test tooling (unlike `antislop-human/contrast-check.py` or `impeccable`'s compiled `impeccable detect` binary). - Several skills (`state...
- **Alasan Keputusan Final:** Upgraded/refined from passive `OPTIONAL` to `ADAPT_PATTERN`: source inspection confirms the prior overlap diagnosis is 100% accurate - installing all 16 skills from `jakubkrehel/skills` alongside `antislop` v3.2.20, `impeccable` v4.3.1, and `ui-ux-pro-max` would bloat skill discovery context and introduce conflicting review protocols w... | Resolusi Fase 3R–6: Clean spacing rhythm & border hairline elevation patterns
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Clean spacing rhythm & border hairline elevation patterns (`public/css/tokens.css; public/css/app-shell.css`)
- **Bukti Verifikasi / Catatan:** FASE_2R_RESEARCH_RECOVERY & DESIGN_ARCHIVE_FASE5.md (DS-TOK-006..007)

#### #020 — jakubkrehel/make-interfaces-feel-better
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/jakubkrehel/make-interfaces-feel-better
- **URL Kanonik / Sumber Riset:** Downloaded the full `main` branch archive (`12` files, ~47 KB total) and read 100% of every file in the repository: `README.md` (15 lines), `LICENSE` (21 lin...
- **Versi / Commit Hash Diinspeksi:** main @ 6d9f2f1df10e8ce2ae1708598a73b0506fb98794 (pushed 2026-11-18T01:42:39Z; 4,304 stars; 189 forks)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** jakubkrehel/make-interfaces-feel-better is a documentation-only Agent Skill (installable via `npx skills add jakubkrehel/make-interfaces-feel-better`) focused strictly on micro-level UI polish and interaction details rather than full layout, color-system, or UX-writing audits. It provides 19 prescriptive design-engineering rules across...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Core philosophy: great interfaces emerge from compounding micro-details adapted to the target project's existing styling system (plain CSS, Tailwind, or CSS-in-JS) without introducing a second styling stack. Key principles include: concentric border radii (`outerRadius = innerRadius + padding`), optical over geometric alignment, layere...
- **Kelebihan Utama (Pros):** - Exceptionally crisp, actionable, copy-pasteable CSS and Tailwind recipes with exact numeric bounds (e.g., `scale: 0.96` floor `>= 0.95`, `icon-side padding = text-side padding - 2px`, `outerRadius = innerRadius + padding` capped at `<= 24px` padding). - Explicit framework-ag...
- **Kekurangan / Risiko (Cons):** - Over-prescriptive universal constants in a few rules: `animations.md` insists "Always use exactly these values... do not deviate: scale 0.25 -> 1, blur(4px) -> 0px, spring duration 0.3", which conflicts with Auto-Cuan's tighter motion tokens (`--motion-state: 190ms`, `--moti...
- **Alasan Keputusan Final:** Confirm `ADAPT_PATTERN` (do NOT install via `npx skills add`). Complete source audit of all 12 files confirms the repo is a clean, MIT-licensed 47 KB documentation skill whose value lies in concrete CSS micro-craft checklists (`transition-property` specificity, concentric radius math, `-2px` optical icon-button padding, `::after` non-o... | Resolusi Fase 3R–6: Optical UI feedback, reduced-layout-shift transitions, active tactile state
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Optical UI feedback, reduced-layout-shift transitions, active tactile state (`public/css/motion.css; public/css/landing.css; public/css/auth.css`)
- **Bukti Verifikasi / Catatan:** LANDING_MOTION_AND_PERFORMANCE_REPORT.md (508 frames, p95=17.0ms)

#### #021 — ibelick/ui-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/ibelick/ui-skills
- **URL Kanonik / Sumber Riset:** Read-only inspection of `README.md`, `LICENSE`, `package.json`, `AGENTS.md`, `DESIGN.md`, `SECURITY.md`, `bin/ui-skills.js`, `bin/ui-skills.ts`, `bin/ui-skil...
- **Versi / Commit Hash Diinspeksi:** v0.2.4 (npm ui-skills@0.2.4, gitHead 47f255e213fe381cad4691ca8738e43cbc16b20e) / main commit 1a2f2bf91b18365abc102b67400f48ab1046b449 (2026-11-25T12:44:32Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** UI Skills (`ibelick/ui-skills` & `ui-skills.com`) is a dual-purpose design-engineering skill registry and first-party skill suite authored by Julien Thibeaut. It indexes 844 curated agent skills across 125 publishers and 27 topics, pairs them with 47 interactive Playbook UI craft demos, and ships 11 first-party `ibelick/*` `SKILL.md` r...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Centers on 'quiet, editorial, code-first' design engineering (`DESIGN.md` in repo): minimal token sets, neutral surfaces with subtle hairlines (`ring-1 ring-line-default`), sentence-case labels, tabular numerals for data, restraint in color/accent/glow/gradient usage, compositor-only motion (`transform`/`opacity`), and non-destructive ...
- **Kelebihan Utama (Pros):** - `improve-ui/SKILL.md` provides an unusually disciplined read-only audit workflow: 3-proof gate (Contract, Runtime, Correction), explicit falsification pass (`Vet findings`), max 3 ranked findings, and a self-contained `plan-template.md` for handoff without inventing product ...
- **Kekurangan / Risiko (Cons):** - `baseline-ui/SKILL.md` is tightly coupled to React/Tailwind stacks (`MUST use Tailwind CSS defaults`, `MUST use motion/react`, `SHOULD use tw-animate-css`, `MUST use cn (clsx + tailwind-merge)`, `Base UI`/`Radix`/`React Aria`, `NEVER use useEffect for render logic`), which c...
- **Alasan Keputusan Final:** Confirmed `OPTIONAL` (upgraded with precise scope). Prior Fase 2 correctly flagged React/Tailwind coupling (`baseline-ui`) and overlap, while this deep source audit uncovered a nuance: `improve-ui`, `fixing-accessibility`, `fixing-motion-performance`, and `fixing-metadata` are actually stack-agnostic and contain high-discipline review ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/021_ibelick_ui_skills.md)

#### #022 — ConardLi/garden-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/ConardLi/garden-skills
- **URL Kanonik / Sumber Riset:** Read directly from upstream `main` (`f2d7adeaf53dcce3d0eb19cbffe8c04f4c636c2a`): `LICENSE`, `.claude-plugin/marketplace.json` (v0.5.0), root `package.json`, ...
- **Versi / Commit Hash Diinspeksi:** commit f2d7adeaf53dcce3d0eb19cbffe8c04f4c636c2a (2026-11-19T12:10:47Z); marketplace v0.5.0; web-design-engineer v1.3.0, motion-showreel v0.2.1, web-video-presentation v1.2.3, gpt-image-2 v1.0.4, beautiful-article v0.1...
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** ConardLi/garden-skills is an MIT-licensed open-source collection of 6 Agent Skills for Claude Code, Cursor, Codex CLI, Gemini CLI, and OpenCode. Its core UI skill is `web-design-engineer` (v1.3.0), which frames the agent as a design engineer with a 5-dial calibration model, 25 named style recipes, contextual anti-pattern checks, preser...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** `web-design-engineer` enforces progressive disclosure (`SKILL.md` -> on-demand `references/` and single-file `style-recipes/<anchor>.md` rather than preloading all 25 recipes), a 5-dial `Design Read` (`visual-variance`, `motion-intensity`, `information-density`, `asset-dependence`, `brand-fidelity` 1-10), and an "Asset > Spec" rule tha...
- **Kelebihan Utama (Pros):** - `redesign-protocol.md` provides a crisp `Extension` / `Redesign · Preserve` / `Redesign · Overhaul` decision matrix, Protected Contracts list (routes, form names, analytics selectors, a11y, persistent keys), and an 8-step low-risk modernization order. - `failure-patterns.md`...
- **Kekurangan / Risiko (Cons):** - `web-design-engineer` enforces 3 mandatory stop-and-wait user checkpoints (`Step 3` system declaration, `Step 4` v0 draft, `Step 5` non-trivial choices), creating friction alongside Auto-Cuan's existing `impeccable` and `superpowers` workflows. - Its technical defaults favor...
- **Alasan Keputusan Final:** Prior decision `OPTIONAL` is confirmed by source inspection. `ConardLi/garden-skills` is high quality and MIT-licensed, and `web-design-engineer` v1.3.0 contains thoughtful references (`redesign-protocol.md`, `design-calibration.md`, `failure-patterns.md`, `browser-acceptance.md`). However, installing the skill pack into Auto-Cuan is r...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/022_conardli_garden_skills.md)

#### #023 — marvkr/better-design
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/marvkr/better-design
- **URL Kanonik / Sumber Riset:** Read GitHub repo metadata and commits via api.github.com; README.md, LICENSE, glama.json, skills-lock.json, skills/better-design/SKILL.md, and registry/cashm...
- **Versi / Commit Hash Diinspeksi:** 90c30f7dc3efa90da70b37674e8c9a012716d486 (2026-11-23) / npm better-design@0.53.0
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** marvkr/better-design is an agent skill (skills/better-design/SKILL.md) paired with a shadcn-compatible component registry (99 design systems synced per latest commit, 89 listed on /design-systems) and a hosted MCP server (better-design@0.53.0 CLI/installer pointing to https://better-design.com/api/mcp). It aims to feed coding agents cu...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Enforces token-first semantic styling (avoiding raw palette classes in favor of --background, --foreground, --primary, --border, --ring in OKLCH), keeping one consistent icon library per project, preserving an existing app's brand via CSS token extraction rather than overwriting it, and running structured post-build verification (get-r...
- **Kelebihan Utama (Pros):** Large multi-aesthetic catalog (89-99 design systems including fintech/dashboard themes like Stripe and Cornflower with OKLCH semantic tokens, plus 80+ shadcn components including data-table, filter-table, diff-table, command, and ix-* micro-interaction primitives); agent-frien...
- **Kekurangan / Risiko (Cons):** Not a local self-contained skill/library: all core intelligence runs on Better Design Labs Inc.'s remote SaaS MCP with metered quotas (25 calls keyless, 300 calls/mo + 10 generation credits on Free Limited, $20-$24/mo for Pro); components target React + Tailwind CSS + Radix UI...
- **Alasan Keputusan Final:** Tightened from OPSIONAL to REJECT. Beyond duplicating DESIGN.md and locally installed impeccable/antislop/ui-ux-pro-max skills, direct source/doc inspection proved four disqualifiers: (1) emitted UI registry targets React + Tailwind + Radix UI, incompatible with Auto-Cuan's vanilla JS SPA; (2) it is a metered remote SaaS MCP (25 keyles...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/023_marvkr_better_design.md)

#### #024 — garrytan/gstack
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/garrytan/gstack
- **URL Kanonik / Sumber Riset:** Inspected GitHub repo metadata and HEAD commit (main @ e6dd567349e85506127c2f4cf69a0392923c032c), package.json (v1.104.0), VERSION (1.104.0.0), LICENSE (MIT)...
- **Versi / Commit Hash Diinspeksi:** v1.104.0 (VERSION 1.104.0.0) @ main e6dd567349e85506127c2f4cf69a0392923c032c (2026-11-25T22:33:05Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Opinionated multi-role AI coding workflow pack and browser/QA toolchain created by Garry Tan (Y Combinator) for Claude Code and secondary agent harnesses. Bundles 63+ slash-command skills (/office-hours, /plan-ceo-review, /plan-eng-review, /plan-design-review, /review, /qa, /design-review, /gstack-ship, /land-and-deploy, /careful, /fre...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Built around ETHOS.md: 'Boil the Ocean' (100% coverage for minimal code, no deferred tests), 'Search Before Building' (4-rung reuse ladder), 'User Sovereignty' (models recommend, humans decide - even when two AI models agree), 'Honest Work' (no weakening gates/timeouts/tests without explicit human approval), 'Attack the Premise', idemp...
- **Kelebihan Utama (Pros):** - Transparent engineering honesty: README.md openly publishes Nov 2026 H2H evals (geva-540 / geva-565) showing gstack did not raise bug-fix rates (58/100 with gstack vs 61/99 without; 29/60 security fixes in both). - Strong security engineering on its own browser daemon: physi...
- **Kekurangan / Risiko (Cons):** - Heavy multi-runtime stack (~73 MiB repo, 63 skills, Bun >= 1.4.2 + Playwright + patched playwright-core + sharp + @huggingface/transformers + 5 ~58MB compiled binaries + headless Chromium daemon). - Windows & Gemini explicitly relegated to 'Minimal support' in docs/support-t...
- **Alasan Keputusan Final:** Confirmed REJECT. Deep source inspection of v1.104.0 verifies and strengthens the prior Fase 2 REJECT decision across five concrete axes: (1) heavy Bun >= 1.4.2 + 5 compiled binaries + Chromium daemon stack incompatible with Auto-Cuan's lean Node.js 22 / Vanilla JS / 1 vCPU 0 Swap VPS footprint; (2) explicit 'Minimal support' tier for ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/024_garrytan_gstack.md)

#### #025 — NVIDIA/SkillSpector
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/NVIDIA/SkillSpector
- **URL Kanonik / Sumber Riset:** Read GitHub API metadata, LICENSE, THIRD_PARTY_NOTICES.md, SECURITY.md, pyproject.toml, Dockerfile, .github/workflows/ci.yml, model_registry.yaml, README.md ...
- **Versi / Commit Hash Diinspeksi:** v2.13.7 / commit 02894ec5b8a0a70637df5a6b45763de92940cedd (main, 2026-11-25T17:30:20Z)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_SECURITY`)
- **Ringkasan Fungsi & Hasil Riset:** NVIDIA/SkillSpector is an Apache-2.0 static and optional LLM-semantic security scanner built to vet AI agent skills (SKILL.md manifests, bundled scripts, MCP servers/manifests, zips, Git repos, and URLs) prior to installation as part of the NVIDIA Verified Skills pipeline. It detects prompt injection, data exfiltration, privilege escal...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Fail-closed resource accounting (bounded discovery, archive expansion, YAML frontmatter, AST chars, and ledger events where hitting any cap marks coverage incomplete rather than silently passing), never executing scanned target code, credential-independent LangGraph construction so missing LLM keys emit explicit status instead of disap...
- **Kelebihan Utama (Pros):** Covers 71 patterns across 17 AI-agent-specific categories (P1-P9, AR1-AR3, E1-E5, PE1-PE3, SC1-SC6/SC8-SC10, EA1-EA5, OH1-OH3, MP1-MP3, TM1-TM3, RA1-RA2, TR1-TR3, AST1-AST9, TT1-TT5, YR1-YR4, LP1-LP4, TP1-TP4 with MITRE ATLAS AML.T0110) that generic SAST/SCA tools miss. Strong...
- **Kekurangan / Risiko (Cons):** Requires Python >=3.12,<3.16 with heavy dependencies (LangGraph, LangChain, boto3, yara-python, tree-sitter); local Windows workstation currently has Python 3.14.5, where yara-python 4.5.4 lacks prebuilt wheels (README/issue #1008 warns source builds require C/OpenSSL toolchai...
- **Alasan Keputusan Final:** Retain ADOPT based on verified v2.13.7 source, Apache-2.0 licensing, active NVIDIA maintenance, and deep static+AST+taint+YARA+MCP coverage tailored specifically to agent skills. Pilot 3A implementation must enforce four verified operational rules: (1) install via `uv --python 3.13` or Docker `python:3.12` (avoiding local Python 3.14.5... | Resolusi Fase 3R–6: Agent skill security & secret leak auditing discipline
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Agent skill security & secret leak auditing discipline (`tools/repo-security-audit.js; .agents/skills/security-*`)
- **Bukti Verifikasi / Catatan:** node tools/repo-security-audit.js (0 findings)

#### #026 — Leonxlnx/taste-skill-classics
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/Leonxlnx/taste-skill-classics
- **URL Kanonik / Sumber Riset:** Inspected via GitHub REST API and raw.githubusercontent.com: repository metadata and full recursive git tree at commit 5e08c9383dc4ad7fc0df70e1ac8cfa09ec3563...
- **Versi / Commit Hash Diinspeksi:** v1.0.0 / 5e08c9383dc4ad7fc0df70e1ac8cfa09ec356305 (archived from Leonxlnx/taste-skill v2.1.2)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Archive repository holding the seven pre-v2 legacy design skills split out from Leonxlnx/taste-skill (up to v2.1.2) in October 2026 so upstream could consolidate around a single active skill (design-taste-frontend, now at v2.5.1). Contains seven opt-in Agent Skills (soft-skill/high-end-visual-design, minimalist-skill/minimalist-ui, bru...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Each classic skill encodes a distinct pre-v2 aesthetic or prompt-discipline pattern: soft-skill enforces "Double-Bezel" nested hardware-like containers, Ethereal Glass/Editorial Luxury/Soft Structuralism vibes, and cubic-bezier spring motion; minimalist-skill enforces warm monochrome (#F7F6F3/#FFFFFF) with washed pastel pills and macro...
- **Kelebihan Utama (Pros):** (1) Explicit opt-in gating (`disable-model-invocation: true`) prevents accidental aesthetic hijacking across unrelated tasks; (2) Strict YAML frontmatter CI check (`tests/frontmatter.mjs`) ensures Claude Code/Codex compatibility; (3) Early anti-slop guardrails like banning `h-...
- **Kekurangan / Risiko (Cons):** (1) Explicitly archived/frozen legacy prompts (pushed 2026-10-19) with no ongoing updates or browser verification gate; (2) `taste-skill-v2-experimental/SKILL.md` (89.4 KB, 1,229 lines) explicitly excludes our use case on line 3 ("Landing pages, portfolios, and redesigns. Not ...
- **Alasan Keputusan Final:** Confirmed `REJECT`. Independent source audit of all 7 skills in `Leonxlnx/taste-skill-classics` verifies that the repo is strictly a frozen pre-v2 archive from `Leonxlnx/taste-skill` (`v2.1.2`, Oct 2026) kept only for backward compatibility. Beyond being superseded by `taste-skill` `2.5.1` (#13), these classic skills target marketing l...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/026_leonxlnx_taste_skill_classics.md)

#### #027 — Leonxlnx/imagegen-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/Leonxlnx/imagegen-skills
- **URL Kanonik / Sumber Riset:** Reviewed GitHub API repo/commit metadata plus full source of README.md (2,255 B), LICENSE (1,065 B), .codex-plugin/plugin.json, .claude-plugin/marketplace.js...
- **Versi / Commit Hash Diinspeksi:** 1.0.0 (commit beb16b0d0f4dae9a6f5cb04ea41e97b93a54ab8e)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Leonxlnx/imagegen-skills is an MIT-licensed collection of four prompt/instruction skills split out from Leonxlnx/taste-skill in October 2026 so image generation is separated from frontend code checking. It guides coding agents with image-generation capability to produce website section comps (imagegen-frontend-web), mobile screen flows...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Anti-AI-Slop & Anti-Generic Bias: Bans purple/blue AI glows, floating blobs, glassmorphism-without-purpose, fake KPI strips, fake brand names (Acme, Nexus, Flowbit), and reflexive left-text/right-image hero layouts. - Section/Screen Isolation & Anti-Crop: Enforces 1 separate horizontal image per web section (default 6 for landing pag...
- **Kelebihan Utama (Pros):** - Strong anti-clutter and anti-nested-box rules in image-to-code (§16–17) directly combat card-wall bloat, excessive micro-badges, and pseudo-telemetry labels. - brandkit provides disciplined Brand Intake ("Create from scratch" vs "Build on existing brand"), 5 structured logo ...
- **Kekurangan / Risiko (Cons):** - Fundamentally image-first and marketing-oriented (VISUAL_DENSITY: 3–4, IMAGE_USAGE_PRIORITY: 9, SPACING_GENEROSITY: 8–9); poorly suited for dense operational trading tables, multi-pane charts, or 19-menu financial intelligence workspaces. - Requires an active image-generatio...
- **Alasan Keputusan Final:** CONFIRMED AS OPTIONAL (matches Prior Fase 2 Decision: OPSIONAL). Full source inspection of all four SKILL.md files proves Leonxlnx/imagegen-skills is an MIT-licensed, well-crafted prompt system for marketing comps, mobile app concepts, and brand boards - not a financial workstation UI tool. Because Auto-Cuan already has DESIGN.md v1.1,...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/027_leonxlnx_imagegen_skills.md)

#### #028 — Leonxlnx/unlazy
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/Leonxlnx/unlazy
- **URL Kanonik / Sumber Riset:** Inspected GitHub repo tree and metadata via GitHub API, plus raw main-branch files: package.json, LICENSE, README.md, SKILL.md, SECURITY.md, CHANGELOG.md, re...
- **Versi / Commit Hash Diinspeksi:** v2.1.0 (untagged main; commit 16671491f6679ad9378f52604d3bc2415b4120c7, 2026-09-03)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Leonxlnx/unlazy is an anti-laziness completion-discipline Agent Skill and zero-dependency Node.js CLI verification toolkit (v2.1.0, unreleased on main). It forces AI agents to author machine-checkable acceptance ledgers (GATES.md for solo tasks; .unlazy/<scope>/PLAN.md plus gates/leaf-*.md and gates/node-*.md for orchestrated tasks) be...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Testable completion over prose reports: every runnable gate binds an explicit CHECK: command, EXPECT: matcher, optional CWD:, and automatic-evidence=v1 digest. 2) Explicit consent boundary: CHECK: lines are arbitrary shell code, so normal mode refuses unapproved oracles until --approve records exact bindings outside the repo (~/.unl...
- **Kelebihan Utama (Pros):** 1) Exceptionally rigorous fail-closed Node.js engineering: handles Windows descriptor-vs-path stat identity (statCurrentNamedFile for Node 22/libuv 1.49.2), CRLF preservation, atomic writes, terminal control/bidi stripping, and ReDoS-bounded regex workers. 2) gate-lint.mjs cat...
- **Kekurangan / Risiko (Cons):** 1) Heavy ceremony and state footprint for routine work: solo/orchestrated workflows introduce GATES.md, .unlazy/<scope>/PLAN.md, gates/leaf-*.md, gates/node-*.md, status.log, dispatch.json, lease locks, and ~/.unlazy/approved records. 2) Host-coupled enforcement: install-hooks...
- **Alasan Keputusan Final:** Source review of v2.1.0 confirms NOT installing Leonxlnx/unlazy as an Agent Skill or hook toolkit in Auto Cuan: it heavily overlaps .agents/skills/ (verification-before-completion, writing-plans, executing-plans, superpowers), targets Claude Code/Codex hooks incompatible with Antigravity, adds heavy .unlazy/ ledger/lease ceremony, and ... | Resolusi Fase 3R–6: Skeleton shimmer avoidance of layout collapse & real-content loading boundaries
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Skeleton shimmer avoidance of layout collapse & real-content loading boundaries (`public/js/motion-controller.js (showRouteSkeleton); public/css/motion.css`)
- **Bukti Verifikasi / Catatan:** GLOBAL_MOTION_VERIFICATION_MATRIX.csv (AdminConsole_Subtab_And_Modal_Transition PASS)

#### #029 — superdesigndev/superdesign-skill
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/superdesigndev/superdesign-skill
- **URL Kanonik / Sumber Riset:** Directly fetched and inspected GitHub repo tree, `README.md`, `DESIGN.md`, `INSTALL.md`, `AGENTS.md`, `CHANGELOG.md`, `LICENSE`, `package.json`, `dsh/index.j...
- **Versi / Commit Hash Diinspeksi:** v0.6.0 (repo commit f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b, 2026-08-21) / @superdesign/cli@0.14.0
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** superdesigndev/superdesign-skill is a prompt-and-CLI agent skill bundle (v0.6.0, 1,080 GitHub stars) that drives the Superdesign cloud canvas platform (superdesign.dev) via @superdesign/cli from coding agents such as Claude Code, Cursor, Codex, and DeepSeek Harness. It targets UI design/redesign, multi-page flows, slide presentations, ...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Enforces persistent product visual memory via `.superdesign/design-system.md` (mirroring `AGENTS.md` for UI tokens, typography, motion, and component patterns) and mandates an init-before-design hard gate on real codebases so drafts match existing identity rather than emitting generic shadcn defaults. Separates "existing rendered targe...
- **Kelebihan Utama (Pros):** Well-engineered agent guardrails: deterministic two-path routing (real codebase vs. empty workspace), `.superdesign/resume.json` SHA-256 incremental refresh to avoid repeated full repo scans, strict asset-purpose routing (`reference` vs. `brand` vs. `content`) with content-has...
- **Kekurangan / Risiko (Cons):** Tightly coupled to a commercial, credit-billed cloud SaaS (`superdesign.dev`) requiring interactive browser OAuth (`superdesign login`) and shell execution - unusable offline, headless without auth, or without paid/available credits. Strongly biased toward React/Next.js/Tailwi...
- **Alasan Keputusan Final:** Confirm **OPTIONAL** (redundant for core Auto-Cuan workstation engineering). Deep source inspection proves `superdesign-skill` v0.6.0 is a cloud-tethered wrapper around `@superdesign/cli@0.14.0` + `superdesign.dev` rather than a self-contained design/UI skill, and Auto-Cuan already has four superior local skills installed (`impeccable`...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/029_superdesigndev_superdesign_skill.md)

#### #030 — MengTo/Skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/MengTo/Skills
- **URL Kanonik / Sumber Riset:** Directly read GitHub repository metadata, latest 3 commits (a5b1d3d, 05043c3, 5b095a8), MIT LICENSE, full README.md (564 lines), DEMOS.md, and agent-skills/w...
- **Versi / Commit Hash Diinspeksi:** main @ a5b1d3d (pushed_at 2026-11-25T08:19:17Z, 8,353 stars, 957 forks, no package.json/semver)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** MengTo/Skills is a curated open-source repository of 217 portable Markdown agent skills (SKILL.md playbooks plus optional demo/, references/, scripts/, and assets/) for AI coding agents such as Codex, Claude Code, and Cursor. Its primary goal is turning repeatable design direction, Awwwards-style web landing pages, motion/WebGL/Three.j...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Built around four explicit philosophy pillars in README.md: (1) Prompts are assets (versioned files/stylecards), (2) Specs beat vibes (tight constraints, "change 1-2 things only"), (3) References beat paragraphs (screenshots/demos carry spacing, fonts, and rhythm), and (4) Skills are procedural operating procedures with defaults and pi...
- **Kelebihan Utama (Pros):** - Clear separation of passive UI hygiene (no-ai-design-slop) vs. evidence-only formal review (audit-ai-design-slop) that avoids assigning arbitrary slop scores and requires citing concrete DOM/copy/screenshot evidence. - Concrete frontend runtime-hygiene playbook in optimize-w...
- **Kekurangan / Risiko (Cons):** - Heavy skew away from financial workstations: out of 217 skills, 102 are web-design (largely landing pages, WebGL/3D, glassmorphism, decorative CSS/hover trails), 31 are game-development/game-combat VFX, 30 are Three.js 3D scenes, 14 are SVG illustration styles, and 12 are me...
- **Alasan Keputusan Final:** Confirmed OPTIONAL (matches Prior Fase 2 decision "OPSIONAL - Redundan dengan stack utama"). Deep inspection of MengTo/Skills (217 skills across 10 categories) confirms that the vast majority covers 3D/Three.js worlds, Diablo-like combat VFX, playable web games, SVG spot illustrations, HeyGen/Shorts video editing, and Tailwind/React/GS...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/030_mengto_skills.md)

#### #031 — LottieFiles/motion-design-skill
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/LottieFiles/motion-design-skill
- **URL Kanonik / Sumber Riset:** Fetched and inspected via `curl.exe -sSL` and `git ls-remote`: root `README.md`, `LICENSE` (MIT), `skills/motion-design/SKILL.md` (389 lines, v1.0.0), `direc...
- **Versi / Commit Hash Diinspeksi:** 1.0.0 (commit d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb on main)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`DOCUMENTATION_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** LottieFiles/motion-design-skill is an implementation-agnostic AI agent skill (packaged for `npx skills add`) that teaches agents motion direction before writing animation code. Rather than shipping a JS/Lottie runtime, it provides structured Markdown decision trees, timing/duration/easing lookup tables, motion personality archetypes, D...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Philosophy-first ("Three Pillars": Emotional Intent, Visual Narrative Setup→Action→Resolution, Motion Craft) paired with 4 brand archetypes (`Playful`, `Premium`, `Corporate`, `Energetic`) and 3 Brand Motion constants (signature easing for 80% of UI, 3-tier duration palette, consistent entrance pattern). Enforces strict directional eas...
- **Kelebihan Utama (Pros):** - Clear quantitative guardrails missing from generic CSS guides: explicit exit asymmetry (65–75% of entrance), distance-to-duration scaling (`0.8x`–`1.6x`), `<500ms` total stagger cap, and `<20` animated elements per viewport budget. - Explicit **Content Type Adaptation** tabl...
- **Kekurangan / Risiko (Cons):** - **Anti-workstation "Three Layers" mandate**: `SKILL.md` marks "Always three motion layers - primary + secondary + ambient" as CRITICAL, and `ambient-continuous.md` promotes infinite breathing/floating/parallax loops - directly contradicting Auto-Cuan's `DESIGN.md` §2.7/§54 a...
- **Alasan Keputusan Final:** Confirmed **ADAPT_PATTERN**. Deep inspection of all core Markdown modules in `LottieFiles/motion-design-skill` (`v1.0.0`, MIT) alongside Auto-Cuan's `DESIGN.md`, `public/canonical-motion.js`, `impeccable/reference/animate.md`, and `antislop-ui` confirms we should **neither install the skill nor adopt Lottie/Creator MCP**, because: (1) ... | Resolusi Fase 3R–6: Reduced-motion safety & viewport-paused SVG decoration choreography (no heavy Lottie runtime)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Reduced-motion safety & viewport-paused SVG decoration choreography (no heavy Lottie runtime) (`public/landing.html; public/js/landing.js (syncSvgAnimations); public/css/motion.css`)
- **Bukti Verifikasi / Catatan:** test/v7-phase5d-ui-qa.test.js (5D-02); LANDING_MOTION_AND_PERFORMANCE_REPORT.md

#### #032 — GuidanceStudio/uxui-audit-skill
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/GuidanceStudio/uxui-audit-skill
- **URL Kanonik / Sumber Riset:** Downloaded and inspected all 11 files in `main @ 997ce6e` (latest commit 2026-11-23, authored by `Ymx1ZQ` and `claude`): `README.md` (104 lines), `LICENSE` (...
- **Versi / Commit Hash Diinspeksi:** main @ 997ce6e1b288b4d556ed67b6cf9bb34f78f37087 (2026-11-23, M32 plain-folder distribution; skill docs reference v0.4 / M1-M32)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** `GuidanceStudio/uxui-audit-skill` is a framework-agnostic Agent Skill (`SKILL.md` standard) for running screenshot-led UX/UI audits of rendered web interfaces rather than source code. It guides multimodal (or image-description-MCP-backed) coding agents through a 5-phase workflow (Scope, Capture, Analyze, Report, Guard) across 13 UX/UI ...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Pixels-first, source-second: audits rendered UI screenshots so real layout, copy, state, and overflow defects surface without reading app internals. 2) Router + progressive disclosure: `SKILL.md` acts as a compact L1/L2 router (~3.7 KB) that defers detailed checklists (`dimensions.md`, `workflow.md`, `capture.md`, templates) on dema...
- **Kelebihan Utama (Pros):** - Explicit coverage of defects generic UI skills overlook in Dimension 4 & 5: mixed-language i18n leaks (title/nav/headers/buttons), internal-jargon leaks (`...Page`, ticket codes, file/script paths, config keys, UUIDs, stack traces), and red/error-shaped empty states. - Disci...
- **Kekurangan / Risiko (Cons):** - Very small community adoption and validation: live GitHub check shows only 2 stars, 0 forks, 0 watchers, single-maintainer (`Ymx1ZQ` + `claude` co-author), and no automated test suite for the skill or `capture.mjs` itself. - `scripts/capture.mjs` is too naive for client-side...
- **Alasan Keputusan Final:** Confirm `REJECT`. Full source inspection of `main @ 997ce6e` confirms the skill is cleanly written (MIT, 13-dimension checklist, honest S4 refutation cap, `.uxui-audit/accepted.tsv`), and even received minor maintenance up to `2026-11-23` (M32 plain-folder distribution), but live GitHub adoption remains negligible (`2` stars, `0` forks...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/032_guidancestudio_uxui_audit_skill.md)

#### #033 — numen111104/mobile-ux-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/numen111104/mobile-ux-skills
- **URL Kanonik / Sumber Riset:** Cloned full repo (`0a69067`, 66 files, 1,807,279 bytes) to scratch and read `README.md`, `LICENSE`, `mobile-ui-ux/SKILL.md`, `mobile-ui-ux/references/{data-d...
- **Versi / Commit Hash Diinspeksi:** main @ 0a69067a8408b3ffa92949394c416f9bfaa21269 (2026-10-07T17:40:35Z, single commit, 0 releases/tags)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** A technology-agnostic Agent Skills bundle (Claude Code / Agent Skills Markdown format) containing three interconnected skills: `mobile-ui-ux` (rulebook for mobile behavior, data-dense UI, accessibility, motion, and review scoring), `pwa-from-reference-ui` (extracts layout/tokens from UI screenshots into a vanilla HTML/CSS/JS PWA shell)...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** 1) Progressive disclosure across 18 topical `references/*.md` files loaded on demand rather than bloating `SKILL.md` (169 lines). 2) Strict evidence honesty with inline class tags (`[S]` standard, `[P]` platform, `[R]` research, `[C]` consensus, `[H]` heuristic, `[T]` trend, `[L]` legal) and explicit "Evidence limits" sections flagging...
- **Kelebihan Utama (Pros):** - `data-dense.md` gives concrete enterprise/finance mobile rules: task-table-first conversion, table-by-job matrix (cards vs sticky-col horizontal scroll with `role="region"` + `tabindex="0"` vs SAP pop-in rows), `font-variant-numeric: tabular-nums` + `Intl.NumberFormat` accou...
- **Kekurangan / Risiko (Cons):** - Zero community traction or maintenance: 0 stars, 0 forks, single commit (`0a69067` on 2026-10-07), 0 issues/PRs. - Explicitly unfinished validation: `README.md` states "The two PWA skills have not yet been run end to end." `RESEARCH-REPORT.md` confirms audit agents `A3` (mot...
- **Alasan Keputusan Final:** Upgraded from `REJECT` to `ADAPT_PATTERN` (still DO NOT install the skill repo) after full source review. Live checks confirm Prior Fase 2's core risk signals: 0 stars, 1 commit, incomplete internal audits (`A3`/`A4` stopped), unapplied `T2`/`T3` fixes, zero executable E2E scripts, and `README.md` explicitly admitting the two PWA skill... | Resolusi Fase 3R–6: Mobile-first 320px-768px zero-overflow reflow, >=16px inputs, >=44px tap targets, bottom bar 4+1
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Mobile-first 320px-768px zero-overflow reflow, >=16px inputs, >=44px tap targets, bottom bar 4+1 (`public/css/app-shell.css; public/css/auth.css; public/css/landing.css; public/css/financial-workspace.css`)
- **Bukti Verifikasi / Catatan:** test/v7-phase5d-ui-qa.test.js; Chrome responsive 320..1920px 0px overflow checks

#### #034 — alchaincyf/huashu-design
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/alchaincyf/huashu-design
- **URL Kanonik / Sumber Riset:** Read upstream master files: SKILL.md (253 lines), README.md (519 lines), LICENSE (MIT, 21 lines), package.json (41 lines), SECURITY.md (68 lines), references...
- **Versi / Commit Hash Diinspeksi:** v3.5.0 (master @ 59065698ad63f87ea1532c126c87f488d4f93fd6, 2026-11-23T14:10:32+08:00; tag v3.5.0 @ 937113133ae446a69ea19d4ceed6cbd2ed3c7735)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** HTML-native, agent-agnostic Agent Skill (v3.5.0 by alchaincyf / 花叔) for generating high-fidelity standalone HTML prototypes (Web, iOS/Android, WeChat miniprogram), 1920x1080 HTML slide decks exportable to editable PPTX/PDF, timeline animations (MP4/GIF), print-style infographics, Xiaohongshu 3:4 card sets, App Store promo screenshots, ...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** (1) Context-first derivation (design-context.md): lift 30+ exact token values from existing codebases/brand specs before designing, backed by a 5-step Brand Asset Protocol (ask -> search official brand pages -> download SVG/HTML/screenshots -> grep hex values -> lock brand-spec.md). (2) Addition-over-prohibition (directions.md): mandat...
- **Kelebihan Utama (Pros):** - Factual DOM + perceptual screenshot linting in scripts/design_lint.py: measures computed styles and SVG getScreenCTM() scaling, resolves effective backgrounds via elementsFromPoint, samples oklch/color-mix colors via a 1x1 canvas, and detects 'skin-swapped identical skeleton...
- **Kekurangan / Risiko (Cons):** - Explicitly unsuitable for production apps: SKILL.md line 59 states production Web Apps, SEO sites, and backend-backed systems do not use this skill. - Mandatory workflow friction: the 3-Direction Gate (dir-1..3.html) forces generating 3 prototypes and halting for user select...
- **Alasan Keputusan Final:** Retain decision as OPTIONAL (do NOT install into Auto-Cuan's .agents/skills/ or .claude/skills/). Source inspection of v3.5.0 confirms two hard disqualifiers for core workflow adoption: SKILL.md explicitly excludes backend-backed production Web Apps, and its mandatory 3-Direction Gate, React 18 + Babel prototype assumptions, and 430+ C...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/034_alchaincyf_huashu_design.md)

#### #035 — bergside/awesome-design-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/bergside/awesome-design-skills
- **URL Kanonik / Sumber Riset:** Inspected root repo structure (README.md, LICENSE, skills/, registry-examples/; no package.json - raw URL 404), full README.md, MIT LICENSE, skills/index.jso...
- **Versi / Commit Hash Diinspeksi:** f631a09b4fcc0166f2e2c1a8c81906ef680c57e8 (main); companion CLI typeui.sh@0.7.1
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Curated open-source registry of 67 AI design-system skill presets hosted by Bergside (paired with the TypeUI CLI at github.com/bergside/typeui). Each preset pairs an agent-facing SKILL.md (foundations, accessibility, do/don't rules, authoring workflow, and QA gates) with a human-facing DESIGN.md token/rationale companion. It is a promp...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Separates machine-consumable instruction contracts (SKILL.md) from human-maintained token and rationale docs (DESIGN.md) under one folder per preset. Enforces semantic tokens over raw hex values, WCAG 2.2 AA accessibility with keyboard-first navigation and visible focus states, explicit interaction states (default, hover, focus-visible...
- **Kelebihan Utama (Pros):** - Clean dual-file contract: concise YAML token frontmatter in DESIGN.md paired with structured QA gates and constraint-language rules in SKILL.md. - Lightweight slug-indexed discovery via skills/index.json for deterministic CLI/tooling resolution without scanning directories. ...
- **Kekurangan / Risiko (Cons):** - High boilerplate / low domain specificity: inspected SKILL.md files (83–89 lines) share ~75% identical generic template text across presets (e.g., minimal, corporate, enterprise, impeccable), differing mainly in a few foundation lines. - Shallow token model: DESIGN.md only d...
- **Alasan Keputusan Final:** Re-verified and CONFIRMED as ADAPT_PATTERN. Direct inspection of the actual SKILL.md and DESIGN.md files proves why the prior decision was exact: the 67 presets are shallow, heavily templated (~83–89 lines of identical boilerplate + 8 flat color tokens) and lack financial/workstation rigor, while Auto Cuan already has a 2,978-line DESI... | Resolusi Fase 3R–6: Design skill taxonomy curation into .agents/skills/
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Design skill taxonomy curation into .agents/skills/ (`.agents/skills/README.md; .agents/skills/README.sources.md`)
- **Bukti Verifikasi / Catatan:** Static repository check

#### #036 — frankxai/awesome-design-agent-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/frankxai/awesome-design-agent-skills
- **URL Kanonik / Sumber Riset:** Shallow-cloned `main` at `579e6a8` (51 repo files excluding `.git`, plus `.asph-wip` patch) and read `README.md`, `ARCHITECTURE.md`, `AGENTS.md`, `LICENSE`, ...
- **Versi / Commit Hash Diinspeksi:** main @ 579e6a836f31c86752ab3abac1a4720b46cb9c54 (2026-11-05 03:52:00 +0100; registry auditDate 2026-08-21)
- **Lisensi:** CC0-1.0
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Public curation, cross-harness comparison, and design-QA rubric repository (`frankxai/awesome-design-agent-skills`) serving as the discovery layer paired with `frankxai/starlight-design-intelligence` (owned brand authority). Maps agentic design workflows across 4 stages (`Generation`, `Polish`, `Systemization`, `Audit`), catalogs 32 cu...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Separates public skill discovery, owned brand authority, specialist skill acceleration (`impeccable`, `ui-ux-pro-max`, `frontend-design`, `emilkowalski/skills`), deterministic audits, and production proof - explicitly forbidding the same agent from acting as maker, verifier, and approver (`rankings/ultimate-loops.md`). Enforces "star-c...
- **Kelebihan Utama (Pros):** 1) High-signal comparison of 2026 design-agent tooling (`Impeccable`, `UI UX Pro Max`, `Taste Skill`, `Emil Kowalski`, `ibelick/ui-skills`, `Vercel WDG`, `Google Stitch`) with explicit adoption boundaries - noting `Taste Skill` is not a dashboard/data-product default and `UI U...
- **Kekurangan / Risiko (Cons):** 1) Not an installable skill or runnable library (`0` `SKILL.md` files, `0` `package.json`), and `AGENTS.md` points to external sibling paths (`../design-agent-standards/*`, `frankxai/starlight-design-intelligence`) absent from this repository. 2) Target stack bias favors SaaS/...
- **Alasan Keputusan Final:** ADAPT_PATTERN is confirmed after full source inspection and running the repo's own evaluation suite. There is nothing to install (zero `SKILL.md`, zero `package.json`), and Auto Cuan already has the core individual skills (`impeccable`, `ui-ux-pro-max`, `antislop*`, `frontend-design`) locally. Instead, Auto Cuan should adapt four concr... | Resolusi Fase 3R–6: Design checklist cross-referencing
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Design checklist cross-referencing (`.agents/skills/README.sources.md`)
- **Bukti Verifikasi / Catatan:** Static repository check

#### #037 — gptnius/skills-library
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/gptnius/skills-library
- **URL Kanonik / Sumber Riset:** Read-only audit inspected the full 27-entry Git tree (commit 6559116), README.md, LICENSE, ATTRIBUTION.md, INDEX.md, WORKFLOW.md, MAINTENANCE.md, MISSING.md,...
- **Versi / Commit Hash Diinspeksi:** main @ 6559116c5d26c6f445cbbaa014320633e5079c46 (2026-08-02T16:13:50Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** gptnius/skills-library is a Git-tracked curation layer (not a vendored skill mirror) that indexes and builds a local library of AI agent SKILL.md packages across 23 categories (UI/UX, copywriting, motion, 3D/WebGL, audio, design systems, dataviz, mobile, games, SWE lifecycle, AI/LLM engineering, security, 3D/CAD, research/science, and ...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Uses a two-layer separation model: a categorized source-of-truth directory (skills/00-direction/ through skills/22-original/) for browsing, paired with flat activation via symlinks (always-on.txt for ~20 global skills, or project-activate.sh for per-project opt-in) to limit agent context bloat. Enforces a markdown-only runtime posture ...
- **Kelebihan Utama (Pros):** Disciplined curation architecture: separates global always-on skills (20 entries in scripts/always-on.txt) from 713 situational/per-project skills to prevent prompt/context saturation. Honest security and license accounting: QUARANTINE.md inventories stripped hooks/installers ...
- **Kekurangan / Risiko (Cons):** Severe supply-chain and maintenance risk: scripts/sources.txt lists bare GitHub repo URLs with zero commit-SHA, tag, or hash pinning; clone-sources.sh clones HEAD and sync.sh fast-forward pulls arbitrary upstream changes. Low adoption and stagnant maintenance: created 2026-07-...
- **Alasan Keputusan Final:** Maintain REJECT. Direct source inspection confirms all prior Fase 2 concerns and reveals additional concrete reasons not to adopt: (1) the repo is a thin unpinned curation wrapper (4 stars, dormant since 2026-08-02) that shallow-clones 46 third-party repos from mutable default branches without commit-SHA pinning; (2) mixed/problematic ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/037_gptnius_skills_library.md)

#### #038 — PGraeff/frontend-design-pro-agent-skill
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/PGraeff/frontend-design-pro-agent-skill
- **URL Kanonik / Sumber Riset:** Cloned `v1.0.1` (`6555e72`) and read `README.md` (123 lines), `NOTICE` (19 lines), `LICENSE` (Apache-2.0), `skills/frontend-design-pro/THIRD_PARTY_LICENSES.t...
- **Versi / Commit Hash Diinspeksi:** v1.0.1 (commit 6555e72f2a172eacdc2fc6b7ffe4f43d2eb89e82, 2026-07-19)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Portable Agent Skill (`skills/frontend-design-pro`) that combines Anthropic's `frontend-design` creative-direction workflow with `nextlevelbuilder/ui-ux-pro-max-skill`'s BM25 CSV design-intelligence CLI (`scripts/search.py`), adding a concise UI-copy filter and pre-delivery verification checklist for web and native/mobile interfaces.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Enforces a strict 5-step priority hierarchy: (1) User safety, accessibility, and data integrity; (2) Existing product behavior and project design-system conventions; (3) Clear interaction, readable hierarchy, and responsive layout; (4) Product-specific visual character and polish; (5) Decorative novelty. Combines product-specific direc...
- **Kelebihan Utama (Pros):** (1) Pure Python stdlib implementation (`search.py`, `validate_repo.py`, `test_core.py`) with zero external runtime dependencies and clean Windows UTF-8 stdout handling; (2) Strict UI Copy Discipline checklist in `SKILL.md` tailored against LLM filler text inside operational UI...
- **Kekurangan / Risiko (Cons):** (1) Derivative bundle using an older/smaller snapshot of `ui-ux-pro-max` CSVs than our installed `ui-ux-pro-max` (e.g., `ui-reasoning.csv` is 52.9 KB vs 77.6 KB locally, `icons.csv` 20.6 KB vs 58.1 KB, `charts.csv` 19.4 KB vs 23.4 KB, `ux-guidelines.csv` 18.7 KB vs 27.6 KB) an...
- **Alasan Keputusan Final:** Decision remains `OPTIONAL` (do not install into `.agents/skills/` or global skills). Every capability in `PGraeff/frontend-design-pro-agent-skill` v1.0.1 is already covered - with fresher datasets and stricter Auto-Cuan domain rules - by our existing `.agents/skills/frontend-design`, `.agents/skills/ui-ux-pro-max`, global `ui-ux-pro-m...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/038_pgraeff_frontend_design_pro_agent_skill.md)

#### #039 — VisualxIntelligence/motion-tools-and-skills
- **Kategori Katalog:** Agent Skill
- **URL Utama:** https://github.com/VisualxIntelligence/motion-tools-and-skills
- **URL Kanonik / Sumber Riset:** Read directly from `raw.githubusercontent.com` at `main`: `README.md` (139 lines), `LICENSE` (MIT © 2026 Ahmed Albadri), `SOURCES.md` (164 lines, cataloguing...
- **Versi / Commit Hash Diinspeksi:** main @ 69eb0c3d362d4740cacf7b619b1bdf40d3c2c752 (2026-11-24T16:58:44Z, PR #11: Thirteenth survey)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Curated monorepo by Ahmed Albadri (VisualxIntelligence) aggregating 128 surveyed upstream repositories across 13 collection passes (6 Oct–24 Nov 2026) into Claude Code agent skills (`skills/`), brand/design systems (`design/`), AEC workflows (`engineering/`), prompt schemas (`prompts/`), render/QC tools (`tools/`), video starters (`sta...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Core philosophy in `docs/techniques.md`: (1) Every frame is a pure function of time (`render(t)`/`seek(t)` or virtual clock, seeded PRNG, closed-form springs, zero timers/inter-frame state); (2) Storyboard-first with human sign-off and `FACTS.md` grounding so agents never invent on-screen numbers; (3) Independent critic/jury scoring (`...
- **Kelebihan Utama (Pros):** 1. Exceptional empirical synthesis in `docs/techniques.md` and `docs/guides/` (e.g. `motionmaxxing` ~150 rules measured from 53 pro moments & 4,300 seeked moves; `launch-film-grammar` measured on 47 films; `explainer-grammar` `t3 finance chart` rules). 2. Strict license hygien...
- **Kekurangan / Risiko (Cons):** 1. Overwhelmingly video-production and DCC-centric (Blender 5.2/5.3, Unreal, ComfyUI, Remotion, HyperFrames, ffmpeg, WhisperX, Demucs, Fal.ai, ElevenLabs) - 90%+ of tooling is irrelevant to a live browser financial SPA. 2. Heavy multi-runtime dependencies across skills (Python...
- **Alasan Keputusan Final:** Confirmed `ADAPT_PATTERN` (no change from Prior Fase 2). Direct source inspection of `README.md`, `SOURCES.md`, `docs/techniques.md`, and individual `NOTES.md` files proves this repo is a 128-source AI video-production & DCC motion-graphics encyclopedia (Claude Code skills for Remotion, HyperFrames, Blender, Three.js, ffmpeg) rather th... | Resolusi Fase 3R–6: Motion timing ergonomics reference without heavy animation bloat
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Motion timing ergonomics reference without heavy animation bloat (`public/css/motion.css; public/css/landing.css`)
- **Bukti Verifikasi / Catatan:** FASE_2R_RESEARCH_RECOVERY & Landing polish verification

### Kelompok: Design Workspace

#### #040 — nexu-io/open-design
- **Kategori Katalog:** Design Workspace
- **URL Utama:** https://github.com/nexu-io/open-design
- **URL Kanonik / Sumber Riset:** Reviewed repository metadata and source directly via raw.githubusercontent.com, GitHub HTML/Atom feeds, and git ls-remote: README.md, AGENTS.md, QUICKSTART.m...
- **Versi / Commit Hash Diinspeksi:** v0.27.3 (package.json) / release open-design-v0.27.2 (2026-11-19) / HEAD 6a74a1521ea2745fcf448bda7cdb8114f20d19b5 (2026-11-26T11:46:22Z)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** OpenDesign (nexu-io/open-design) is a local-first, Apache-2.0 collaborative AI design-agent workspace and monorepo that turns natural-language briefs into editable web prototypes, live dashboards, slide decks, images, and HyperFrames MP4 motion graphics. Rather than implementing its own agent loop, it detects and orchestrates 26 distin...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Agent-agnostic orchestration over re-implementing an LLM loop: delegates execution to installed coding-agent CLIs via declarative RuntimeAgentDef objects or an MCP stdio server. - Brand-grade contract via DESIGN.md + tokens.css: separates brand identity (151 bundled design-system packages under od-design-system-project/v1) from layou...
- **Kelebihan Utama (Pros):** - Very active, mature open-source engineering (109,613 GitHub stars, HEAD commit 6a74a152 on 2026-11-26, 591 open issues / 879 open PRs) with clean separation between specs, contracts, runtime definitions, and skills. - Concrete, deterministic anti-AI-slop linter (apps/daemon/...
- **Kekurangan / Risiko (Cons):** - Heavy runtime stack incompatible with Auto Cuan production constraints: requires Node ~24, pnpm 10.33.x, Next.js 16 + React 18, Electron 41, Express 5, and native C++ compilation for better-sqlite3 (plus ffmpeg/hyperframes/three/xterm/lexical). - Complex prompt-composition s...
- **Alasan Keputusan Final:** Reaffirm OPTIONAL (OPSIONAL - keep strictly out of production SPA and VPS). Deep source inspection confirms OpenDesign evolved further to 0.27.3 (109,613 stars, Apache-2.0) as a full Next.js 16 + Express 5 + better-sqlite3 + Electron 41 + Node ~24 monorepo for multi-CLI agent orchestration, which is fundamentally incompatible with Auto...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/040_nexu_io_open_design.md)

#### #041 — open-pencil/open-pencil
- **Kategori Katalog:** Design Workspace
- **URL Utama:** https://github.com/open-pencil/open-pencil
- **URL Kanonik / Sumber Riset:** Read and verified primary repository files on `master`: `README.md`, `LICENSE`, `REUSE.toml`, `package.json`, `AGENTS.md`, `vite.config.ts`, `src/app/shell/s...
- **Versi / Commit Hash Diinspeksi:** v0.17.0 (commit 5c787b6)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** OpenPencil is an open-source, AI-native, local-first design editor and Figma alternative built with TypeScript, Vue 3, Skia CanvasKit WASM, Taffy WASM, and Tauri v2. It natively opens and exports `.fig` (Figma Kiwi binary) and `.pen` files, provides 90–100+ AI/MCP canvas tools, supports real-time WebRTC P2P collaboration, and ships a h...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Local-first single-process client architecture eliminating Penpot-style multi-container backends (optional self-hosted Cloud separated under `packages/cloud`). - Direct CanvasKit WASM scene rendering and Taffy WASM flex/grid layout without dual-language layout reimplementation. - Figma Kiwi schema reuse (`SceneGraph` flat `Map<string...
- **Kelebihan Utama (Pros):** - Native `.fig` Kiwi binary read/write and Figma clipboard paste support without requiring a Figma seat or Docker fleet. - Strong programmable surface: `@open-pencil/cli` (`tree`, `query`, `lint`, `analyze`, `export`, `import`, `eval`) and `@open-pencil/mcp` (stdio + HTTP on p...
- **Kekurangan / Risiko (Cons):** - Heavy runtime footprint: CanvasKit WASM + Taffy WASM + Blitz HTML-engine WASM + bundled variable fonts require WebGL 2, ES2023+, CSS `@property`, and a `2984 KiB` (~2.91 MiB gzipped) static startup budget before lazy WASM/font assets. - Incomplete Figma visual parity documen...
- **Alasan Keputusan Final:** Maintain `OPTIONAL` (keep out of Auto-Cuan codebase and `public/vendor/`). Source and npm inspection of `v0.17.0` confirms OpenPencil is an impressive MIT-licensed Figma alternative, but its 47+ MB unpacked Vue 3 + CanvasKit Skia WASM + Taffy WASM + Rust Blitz WASM stack, `2984 KiB` gzipped startup budget, Bun/Vite build requirement, a...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/041_open_pencil_open_pencil.md)

#### #042 — basta/frameground
- **Kategori Katalog:** Design Workspace
- **URL Utama:** https://github.com/basta/frameground
- **URL Kanonik / Sumber Riset:** - Metadata & Repo Hygiene: GitHub API (`basta/frameground`, default branch `master`, 30 stars, 7 forks, 0 open issues, last pushed `2026-07-20T14:31:42Z`), `...
- **Versi / Commit Hash Diinspeksi:** v0.1.0 (master @ 2a793cb792b27de277624fcd57fb64f5b4ff501a, 2026-07-20)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Frameground (v0.1.0) is an experimental, MIT-licensed, filesystem-native infinite canvas for HTML prototypes designed to be driven by CLI AI coding agents (Claude Code, Gemini CLI, OpenCode, Codex) as a local alternative to closed-source tools like Claude Design and Google Stitch. Each screen/frame is stored on disk as a self-contained...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Filesystem-as-source-of-truth: Avoids proprietary binary/cloud design formats so any editor or coding agent can grep, diff, and edit HTML + Markdown files directly. - Separation of identity and volatile geometry: `frames.json` tracks frame `{ id, name, file }`, while `.opendesign/layout.json` stores `{ x, y, w, h }` coordinates to ke...
- **Kelebihan Utama (Pros):** - Clean two-way sync architecture (`chokidar` + SSE + idempotent React Flow node reconciliation in `useFrameSync.ts`) with atomic `.tmp` + `renameSync` file writes on manifest, layout, and `DESIGN.md`. - Real-time CSS variable previewing: `tokensToCss()` flattens nested YAML d...
- **Kekurangan / Risiko (Cons):** - Dev-server-only architecture: `server/plugin.ts` only attaches to Vite's `configureServer` (`npm run dev`); there is no standalone production Node server, and `vite build` only outputs the client SPA. - Early-stage experimental maturity: `v0.1.0`, 30 GitHub stars, not publis...
- **Alasan Keputusan Final:** Confirm **REJECT**. Deep source inspection validates the Fase 2 assessment: `basta/frameground` (`v0.1.0`, 30 stars, Vite dev-only middleware, React 19 + `@xyflow/react` + ACP subprocesses) is an experimental, local-only prototyping canvas for standalone HTML snippets. It adds React/Vite build complexity, weakens iframe isolation (`all...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/042_basta_frameground.md)

#### #043 — aiatelie/ai-atelie
- **Kategori Katalog:** Design Workspace
- **URL Utama:** https://github.com/aiatelie/ai-atelie
- **URL Kanonik / Sumber Riset:** Read GitHub REST API metadata, release tags (v0.1.0–v0.2.0), top 5 commits (including 3175d46 and fca1e3c), root/subdir trees, README.md, AGENTS.md, CHANGELO...
- **Versi / Commit Hash Diinspeksi:** v0.2.0 (commit 3175d46)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** AI Atelier (aiatelie/ai-atelie) is an MIT-licensed, local-first open-source alternative to Anthropic's Claude Design where designers/developers shape HTML, JSX, and CSS artifacts inside a browser editor backed by local coding-agent CLIs. Each project lives as a plain folder under web/projects/<id>/ (containing index.html, DESIGN.md, hi...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Enforces a three-axis UI structure documented in atelier/README.md: Design Tokens (web/src/index.css :root and [data-theme]), Components (web/src/components/**), and a canonical Craft Rulebook (atelier/*.md covering typography, color, anti-ai-slop, state-coverage, animation-discipline, accessibility-baseline, form-validation, rtl-and-b...
- **Kelebihan Utama (Pros):** - Event-sourced SSE canonical log architecture (api/src/services/canonicalEvents.ts & canonicalLog.ts) unifies live streaming, JSONL persistence, and reload-reconnect under pure reduce()/project() folds with I1–I8 invariants and honest withheld-reasoning markers. - Concrete, l...
- **Kekurangan / Risiko (Cons):** - Early-alpha maturity and stalled/concentrated activity: created 2026-05-05, last code push 2026-06-03 (v0.2.0), only 12 stars, 0 forks, and 49 open issues; README homepage https://ai.atel.ie does not resolve DNS. - Incomplete product skill catalog: in skills/index.json, 4 of...
- **Alasan Keputusan Final:** Confirm REJECT. Deep source inspection of v0.2.0 (commit 3175d46) confirms that while aiatelie/ai-atelie has thoughtful engineering internals (event-sourced SSE canonical log in canonicalEvents.ts and per-theme WCAG contrast discipline in atelier/anti-ai-slop.md), it remains an early-alpha (12 stars, 0 forks, 49 open issues, unreachabl...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/043_aiatelie_ai_atelie.md)

#### #044 — style-dictionary/style-dictionary
- **Kategori Katalog:** Design Workspace
- **URL Utama:** https://github.com/style-dictionary/style-dictionary
- **URL Kanonik / Sumber Riset:** Read upstream GitHub main-branch README.md (330 lines), LICENSE (Apache-2.0), package.json (v5.8.0), docs/src/content/docs/versions/v5/migration.md, lib/Styl...
- **Versi / Commit Hash Diinspeksi:** v5.8.0 (commit 795233d9bee6a7b5787d685d75d626df3399d24d, 2026-11-03T21:07:37Z)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `PILOT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_TOKEN_BUILD`)
- **Ringkasan Fungsi & Hasil Riset:** Style Dictionary is an Apache-2.0 build-time design token compiler ("Style once, use everywhere") that ingests hierarchical JSON/JS design tokens - including W3C DTCG ($value/$type) syntax - and transforms them into platform-specific outputs such as CSS custom properties, SCSS, JS/TS, Android XML, and iOS Swift. In Auto-Cuan, its targe...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Single source of truth for design decisions: separate raw/semantic/alias token layers, resolve references via a deterministic graph, and emit platform targets cleanly without runtime CSS-in-JS overhead. Version 5 enforces strict DTCG-aligned reference rules ({token.path} only to leaf token nodes, not groups or sub-properties) and uses ...
- **Kelebihan Utama (Pros):** Native Node.js >=22.0.0 alignment matching Auto-Cuan engines (22.x); full W3C DTCG v2025.10 color-space support (14 spaces via colorjs.io) and $root token naming; built-in outputReferences: true with topological sortByReference() so alias tokens (--ac-pos: var(--ac-positive), ...
- **Kekurangan / Risiko (Cons):** 1) Pure ESM package ("type": "module", "main": null), while Auto-Cuan is "type": "commonjs" - build scripts must be .mjs or use dynamic import(). 2) Built-in transformGroups.css includes size/rem (converts px to rem), which would break Auto-Cuan px assertions in test/design-sy...
- **Alasan Keputusan Final:** Keep PILOT for Pilot 3A: Style Dictionary v5.8.0 is Apache-2.0, targets Node >=22, supports DTCG syntax and CSS var() references natively, and adds 0 bytes to the client bundle. Source inspection uncovered specific Pilot 3A implementation requirements that justify a scoped pilot rather than blind adopt: (1) use an .mjs script (ESM-only... | Resolusi Fase 3R–6: Three-tier Style Dictionary design token source & CSS custom property pipeline
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Three-tier Style Dictionary design token source & CSS custom property pipeline (`D:/auto-cuan-v7-lab/v7-lab/tokens/tokens.json; sd.config.mjs -> public/css/tokens.css`)
- **Bukti Verifikasi / Catatan:** test/wave1-foundations.test.js; test/design-system-tokens-typography.test.js

### Kelompok: Motion and UX

#### #045 — motiondivision/motion
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/motiondivision/motion
- **URL Kanonik / Sumber Riset:** - GitHub API & raw files: repo metadata (35,580 stars, pushed 2026-11-25T09:39:49Z, commit 1fa0e141f7b3f0a4eea258d5debc7dfbe5af6ffc), root README.md, LICENSE...
- **Versi / Commit Hash Diinspeksi:** motion@14.14.0 (npm) / main@1fa0e141f7b3f0a4eea258d5debc7dfbe5af6ffc (2026-11-24) / vendored motion-mini.min.js 8,588 B raw (3,320 B gz)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE_PHASE6`)
- **Ringkasan Fungsi & Hasil Riset:** Motion (formerly Motion One / Framer Motion unified under motiondivision/motion) is a production animation library for vanilla JavaScript, React, and Vue. Its framework-independent DOM surface provides animate() (in a WAAPI-only mini variant and a hybrid JS+WAAPI variant), stagger(), scroll(), inView(), animateLayout() FLIP transitions...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Hybrid engine philosophy: offload compositor-friendly properties (transform, opacity, filter, clip-path) to native Web Animations API (WAAPI) and ScrollTimeline where supported, falling back to a rAF JS engine only for independent transform axes (x/y/rotateZ), SVG path drawing (pathLength/pathOffset), CSS variables, JS objects, and u...
- **Kelebihan Utama (Pros):** - Tiny `motion/mini` footprint: verified in `D:/auto-cuan-2/public/vendor/motion-mini.min.js` at 8,588 B raw / 3,320 B gzip (matching docs' ~3.2 KB claim) while solving WAAPI interruption (`commitStyles` + stop-before-start WeakMap) and batched keyframe resolution (~80% faster...
- **Kekurangan / Risiko (Cons):** - Prebuilt `motion@14.14.0/dist/motion.js` UMD bundle (the only no-bundler `<script>` global build published on jsDelivr) is 191,560 B raw / 64,823 B gzip (50 UMD exports including projection/layout/WAAPI/JS engine) - disproportionately heavy for simple reveals and micro-inter...
- **Alasan Keputusan Final:** Downgraded from PILOT to OPTIONAL (specifically: CSS-native + native WAAPI `element.animate()` wins as the default 0 KB baseline, while `motion/mini` at 3.32 KB gzip is kept OPTIONAL only if merging `D:/auto-cuan-2`'s `v7-motion-shell.js`). Active audit proved two decisive facts: (1) `exhaustive_research_design_recovery` already delive... | Resolusi Fase 3R–6: Lightweight WAAPI MotionMini v14.14.0 runtime (8,588 B MIT) on Landing & App Shell (shifted from Phase 2R OPTIONAL -> Phase 6 Landing Creative ADOPT)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Lightweight WAAPI MotionMini v14.14.0 runtime (8,588 B MIT) on Landing & App Shell (shifted from Phase 2R OPTIONAL -> Phase 6 Landing Creative ADOPT) (`public/vendor/motion-mini.min.js; NOTICE (#6); public/landing.html; public/app.html; public/js/landing.js`)
- **Bukti Verifikasi / Catatan:** LANDING_CREATIVE_VERIFICATION.json (hasMotionMini: true, rAF p95=17.0ms, 637 frames)

#### #046 — juliangarnier/anime
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/juliangarnier/anime
- **URL Kanonik / Sumber Riset:** Reviewed GitHub repo metadata (`juliangarnier/anime`, 75,100 stars, default branch `master`, latest commit `01b81be1df6843ccfe0a71c0699a746bf740dd77`), `READ...
- **Versi / Commit Hash Diinspeksi:** v4.5.0 (npm animejs@4.5.0; commit 01b81be1df6843ccfe0a71c0699a746bf740dd77)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Anime.js (`juliangarnier/anime`, npm `animejs` v4.5.0) is a modular zero-dependency JavaScript animation engine supporting CSS properties, transforms, SVG attributes (`createDrawable`, `createMotionPath`, `morphTo`), JavaScript objects, WAAPI hardware-accelerated animations (`waapi`), timelines, scroll observers, draggables, layout tra...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Anime.js v4 is redesigned around ESM-first tree-shakeable subpaths (`package.json` `exports` across 21 subpaths such as `./svg`, `./waapi`, `./timeline`, `./easings/spring`) with zero runtime dependencies and optional `three` peer dependency. Performance is prioritized via V8 monomorphic/fast-property object shapes (verified in `tests/...
- **Kelebihan Utama (Pros):** - Normalized SVG stroke drawing (`createDrawable` with `pathLength=1000`, CTM-aware `non-scaling-stroke`, and `stroke-linecap` edge fix) plus `createMotionPath` and `morphTo` provide cleaner SVG tooling than raw WAAPI alone. - Official `waapi` submodule and `animejs.com/easing...
- **Kekurangan / Risiko (Cons):** - Full UMD/ESM bundle is substantial for Auto-Cuan's budget: `anime.umd.min.js` is 118,042 B raw (40,699 B gzip) and `anime.esm.min.js` is 118,678 B raw - ~13.7x raw / ~12.3x gzip larger than Auto-Cuan's already-vendored `motion-mini.min.js` (8,588 B raw / 3,320 B gzip). - Spr...
- **Alasan Keputusan Final:** Downgrade from PILOT to ADAPT_PATTERN. The Fase 2 pilot condition ("apabila CSS/WAAPI tidak mencukupi (tetap pilih MAX 1 runtime)") is no longer met: (1) `D:\auto-cuan-2` has already committed its MAX 1 motion runtime to `motion/mini` (`public/vendor/motion-mini.min.js`, 8.59 KB raw / 3.32 KB gzip, wired in `public/v7-motion-shell.js` ... | Resolusi Fase 3R–6: Timeline sequencing pattern adapted to native WAAPI/CSS; anime.umd.min.js kept in v7-lab benchmark only, not bundled in prod public/vendor
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Timeline sequencing pattern adapted to native WAAPI/CSS; anime.umd.min.js kept in v7-lab benchmark only, not bundled in prod public/vendor (`D:/auto-cuan-v7-lab/ (benchmark only); native CSS/WAAPI in public/js/landing.js`)
- **Bukti Verifikasi / Catatan:** Verified public/vendor/ contains motion-mini.min.js, NOT anime.umd.min.js

#### #047 — greensock/GSAP
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/greensock/GSAP
- **URL Kanonik / Sumber Riset:** Directly inspected GitHub API metadata (`greensock/GSAP` on `master`, 31,289 stars, pushed 2026-11-04), npm registry `gsap@3.15.1`, `README.md`, `package.jso...
- **Versi / Commit Hash Diinspeksi:** 3.15.1 (npm gsap@3.15.1; GitHub master pushed 2026-11-04T00:56:41Z)
- **Lisensi:** Standard 'no charge' license: https://gsap.com/standard-license.
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** GSAP (GreenSock Animation Platform) is a zero-dependency, framework-agnostic JavaScript animation engine for sequencing tweens and timelines across CSS properties, SVG attributes, Canvas/WebGL objects, and plain JS values. Beyond core `gsap.to`/`from`/`fromTo` and `gsap.timeline()`, the distribution bundles optional plugins including `...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** GSAP prioritizes deterministic timeline control, cross-browser transform/SVG normalization, and frame-accurate property interpolation via a centralized `requestAnimationFrame` ticker (`_ticker`) rather than native CSS/WAAPI declarative rules. It exposes `gsap.matchMedia()` and `gsap.context()` for responsive breakpoint and `prefers-red...
- **Kelebihan Utama (Pros):** - Unmatched sequencing precision for multi-step timelines, nested stagger/label control, and mid-flight reversal/timeScale manipulation that CSS keyframes cannot express cleanly. - Rich plugin suite (`ScrollTrigger`, `Flip`, `MorphSVGPlugin`, `MotionPathPlugin`, `SplitText`) i...
- **Kekurangan / Risiko (Cons):** - Proprietary non-OSI/non-MIT license (`"license": "Standard 'no charge' license: https://gsap.com/standard-license."`, `license: null` on GitHub) with unilateral amendment and termination clauses owned by Webflow. - Significantly heavier payload than Auto-Cuan's existing stac...
- **Alasan Keputusan Final:** Maintain decision as `OPTIONAL` (do NOT promote catalog `PILOT` to `ADOPT`, and do NOT vendor into `public/vendor/`). Source and license verification confirms GSAP is now free for commercial apps under Webflow's 2025 Standard License, so it is not an absolute legal blocker like AGPL/GPL, but its proprietary Webflow terms (unilateral am...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/047_greensock_gsap.md)

#### #048 — darkroomengineering/lenis
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/darkroomengineering/lenis
- **URL Kanonik / Sumber Riset:** Verified live via GitHub API, npm registry (`lenis@1.3.28`), unpkg dist manifest, and direct reads of `README.md`, `package.json`, `LICENSE`, `packages/core/...
- **Versi / Commit Hash Diinspeksi:** v1.3.28
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Lenis (by darkroom.engineering) is a lightweight, zero-dependency JavaScript smooth-scrolling library designed to normalize wheel, touch, and programmatic scrolling over native browser scroll containers. Its primary target is editorial, storytelling, marketing, and WebGL/GSAP ScrollTrigger-synchronized websites where uniform momentum/l...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Lenis aims to smooth scroll physics without replacing the browser's native scroll position (`wrapper.scrollTo({ behavior: 'instant' })`) so `position: sticky`, IntersectionObserver, and scroll-linked WebGL/GSAP effects stay synchronized. It honors `prefers-reduced-motion: reduce` by default (`respectReducedMotion: true`, forcing `lerp:...
- **Kelebihan Utama (Pros):** - Zero runtime dependencies (`dependencies: null` in `lenis@1.3.28`), clean MIT license, and small standalone bundle (`lenis.min.js` is 18,887 bytes + `lenis.css` 513 bytes). - Preserves native `position: sticky`, `scroll-margin-top`/`scroll-padding-top` math in `scrollTo()`, ...
- **Kekurangan / Risiko (Cons):** - Non-passive `{ passive: false }` wheel/touch listeners with `event.preventDefault()` hijack native browser scroll compositing and add momentum/inertia delay - harmful to high-precision financial table scanning and rapid wheel-zooming on charts. - `README.md` explicitly warns...
- **Alasan Keputusan Final:** Confirm `REJECT`. Independent source audit of `lenis@1.3.28` confirms that Lenis's core mechanism - intercepting native wheel events with non-passive listeners and interpolating scroll targets on the main thread - is fundamentally misaligned with a dense IDX financial workstation. Auto Cuan's tables (`#screenerTableWrap`, `#nkScreenerT...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/048_darkroomengineering_lenis.md)

#### #049 — swup/swup
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/swup/swup
- **URL Kanonik / Sumber Riset:** Direview langsung dari repositori `swup/swup` (`README.md`, `package.json`, `LICENSE`, `src/index.ts`, `src/Swup.ts`) serta modul inti `src/modules/{navigate...
- **Versi / Commit Hash Diinspeksi:** 4.10.0 (commit 7b1d4c597b41c5944d341b60b472fcea5c1de643)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Swup adalah library transisi halaman (page transition library) berukuran ringkas untuk situs multi-halaman berbasis server-rendered (SSR/MPA) seperti static site, PHP, atau Rails/WordPress. Tujuannya mencegat klik tautan standar (`a[href]`), mengambil HTML halaman berikutnya lewat `fetch()`, lalu menganimasikan pergantian kontainer DOM...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Mengusung prinsip progressive enhancement untuk situs SSR: markup HTML tetap menjadi sumber kebenaran setiap URL, sedangkan transisi dikendalikan oleh class CSS pada `<html>` atau container (`is-changing`, `is-animating`, `is-leaving`, `is-rendering`, `is-popstate`). Inti library sengaja dibuat minimal (hanya mengandalkan `delegate-it`...
- **Kelebihan Utama (Pros):** - Integrasi MPA sangat bersih: cukup sediakan container `#swup` dan aturan CSS `.transition-fade` tanpa membangun ulang arsitektur SPA.\n- Deteksi durasi animasi otomatis (`awaitAnimations.ts`) membaca delay/durasi CSS secara akurat beserta fallback timer agar navigasi tidak p...
- **Kekurangan / Risiko (Cons):** - Berbasis full-HTML fetch & `DOMParser`: mengganti DOM kontainer dengan `cloneNode(true)` (`replaceContent.ts`), sehingga menghancurkan instance JS stateful (canvas chart, WebSocket/polling interval, event listener lokal) kecuali di-reinit via hook atau ditandai `data-swup-pe...
- **Alasan Keputusan Final:** Keputusan **REJECT** pada Fase 2 terkonfirmasi 100% akurat dan tetap dipertahankan. Verifikasi source code `swup@4.10.0` (`fetchPage.ts`, `replaceContent.ts`, `navigate.ts`) membuktikan Swup secara fundamental bekerja dengan mengambil HTML penuh dari server dan menukar simpul DOM container, yang berlawanan langsung dengan arsitektur Ke...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/049_swup_swup.md)

#### #050 — barbajs/barba
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/barbajs/barba
- **URL Kanonik / Sumber Riset:** Verified GitHub repo metadata (13,010 stars, 497 forks, last pushed 2024-12-02, latest tag v2.10.3 / main commit a7c99a5), README.md, LICENSE.md, root packag...
- **Versi / Commit Hash Diinspeksi:** @barba/core@2.10.3 (tag v2.10.3 / commit f112930; latest main a7c99a5)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Barba.js (@barba/core) is a PJAX-style page transition library designed to give traditional multi-page HTML websites (MPAs) smooth, SPA-like animated transitions between server-rendered URLs. It intercepts <a> link clicks and popstate events, fetches the destination HTML document via XMLHttpRequest, extracts the [data-barba="container"...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Built around progressive enhancement for MPAs: standard HTML pages remain fully navigable with <a> tags while JS enhances navigation via [data-barba="wrapper"] and [data-barba="container"] attributes plus data-barba-namespace. Uses Promise-based async lifecycle hooks (beforeOnce, once, afterOnce, before, beforeLeave, leave, afterLeave,...
- **Kelebihan Utama (Pros):** Clean async hook pipeline (18 hooks in hooks.ts) and namespace-scoped lifecycle callbacks (Views.ts: beforeLeave, afterLeave, beforeEnter, afterEnter) for MPA websites. Lightweight core with minimal runtime dependencies (is-promise, path-to-regexp) and clean TypeScript definit...
- **Kekurangan / Risiko (Cons):** Fundamentally assumes MPA HTML-page-per-route architecture with <a> navigation and full-HTML XHR fetches - unusable for in-memory SPA panel switching where views live in a single DOM and toggle synchronously via JS buttons. Interrupting an active transition defaults to window....
- **Alasan Keputusan Final:** Confirmed REJECT. Source inspection of @barba/core@2.10.3 (core.ts, Transitions.ts, Prevent.ts, request.ts) proves Barba is strictly an MPA PJAX transition router that intercepts <a> tags, fetches full HTML over XHR, parses with DOMParser, and swaps [data-barba="container"] nodes - forcing hard reloads on interrupted transitions and te...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/050_barbajs_barba.md)

#### #051 — ibelick/motion-primitives
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/ibelick/motion-primitives
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json`, and `components.json` from `ibelick/motion-primitives` (`main`). - Core source components directly inspected: `components/core...
- **Versi / Commit Hash Diinspeksi:** `main` @ `120f64f6ca60348e251f929e9c81f11ccbe45eda` (package.json `"version": "0.1.0"`, Next.js beta registry project)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** UI kit berisi koleksi komponen animasi siap salin (copy-paste UI registry bergaya shadcn) berbasis React, Motion (`motion/react`), Tailwind CSS, dan Radix UI untuk membuat efek teks, angka bergerak (`AnimatedNumber`, `SlidingNumber`), tooltip, accordion, dialog, dan micro-interaction web modern.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Copy-paste registry pattern (`components.json` dengan Tailwind v4 CSS variables, `"style": "new-york"`, `"rsc": true`, `"tsx": true`) yang membungkus primitive `motion/react` (`useSpring`, `useTransform`, `motion.create`) dan `@radix-ui/*` menjadi komponen React terkecil yang bisa dikustomisasi per file proyek. - `animated-number.tsx` ...
- **Kelebihan Utama (Pros):** - Kode sumber tiap komponen pendek (828 B–3 KB), modular, dan mudah dibaca sebagai referensi ergonomika spring angka/digit untuk developer React. - Memisahkan file per komponen core sehingga pengguna React+shadcn tidak perlu menginstal library monolitik.
- **Kekurangan / Risiko (Cons):** - Ketergantungan keras pada React JSX/TSX (`'use client'`, `useEffect`, React hooks), `motion/react`, `react-use-measure`, `@radix-ui/*`, dan Tailwind CSS utility classes - seluruhnya tidak kompatibel dengan SPA vanilla HTML/CSS/JS Auto-Cuan. - Bukan library npm atau UMD stand...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan langsung terhadap `package.json`, `components.json`, `animated-number.tsx`, `sliding-number.tsx`, dan link `LICENSE.md` yang 404 membuktikan bahwa `motion-primitives` adalah UI kit React/Next/Tailwind murni (`'use client'`, `motion/react`, `react-use-measure`, `@radix-ui/*`), tidak menyediakan arte...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/051_ibelick_motion_primitives.md)

#### #052 — airbnb/lottie-web
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/airbnb/lottie-web
- **URL Kanonik / Sumber Riset:** Memeriksa README.md (352 baris), package.json, LICENSE.md, rollup.config.js (216 baris), index.d.ts, player/js/main.js, player/js/modules/full.js, player/js/...
- **Versi / Commit Hash Diinspeksi:** v5.13.0 (npm 5.13.0 published 2025-05-21; GitHub master commit bede03d25d232826e0c9dca1733d542d8a7754fb)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Render animasi vektor Adobe After Effects (diekspor sebagai JSON melalui plugin Bodymovin) secara native di browser menggunakan SVG, Canvas 2D, atau Hybrid HTML. Dalam ekosistem Auto-Cuan, kandidat perannya diusulkan terbatas hanya untuk ilustrasi empty state terisolasi dan visual edukasi non-tabel.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Designer-authored motion pipeline: memisahkan pekerjaan kreatif di Adobe After Effects (Bodymovin exporter) dari kode runtime engineer, dengan API pemutaran deklaratif (loadAnimation, data-animation-path) atau imperatif (play, pause, goToAndStop, playSegments, setSpeed, setDirection). Menyediakan varian build modular (full vs *_light, ...
- **Kelebihan Utama (Pros):** - Lisensi MIT bersih (Copyright 2015 Bodymovin) dan nol runtime dependencies/peerDependencies pada package.json maupun registry npm. - Tersedia build ringan (lottie_light.min.js) yang membuang ExpressionManager dan filter efek SVG jika hanya membutuhkan animasi vektor dasar. -...
- **Kekurangan / Risiko (Cons):** - Beban bundle tetap besar untuk sekadar ilustrasi sekunder: lottie.min.js 305.704 B raw (76.651 B / 74,9 KB gzip), lottie_svg.min.js 242.630 B raw (62.749 B / 61,3 KB gzip), dan bahkan lottie_light.min.js masih 168.394 B raw (46.721 B / 45,6 KB gzip) - ~19,6x lebih besar dari...
- **Alasan Keputusan Final:** Ditetapkan menjadi REJECT untuk ruang lingkup Auto-Cuan V7 Financial Workstation (mempertegas keputusan Fase 2 OPSIONAL). Alasan berbasis bukti: (1) DESIGN.md V2.0 (finalized 2026-11-26) §51 tidak lagi mencantumkan Lottie dalam hierarki teknologi motion dan §57 melarang "cute decorative emptiness", sementara docs/PEDOMAN-MOTION.md yang...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/052_airbnb_lottie_web.md)

#### #053 — mrdoob/three.js
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/mrdoob/three.js
- **URL Kanonik / Sumber Riset:** - Verified HTTP 200 on `https://github.com/mrdoob/three.js`, `https://threejs.org/`, `https://threejs.org/manual/`, `https://threejs.org/docs/index.html`, an...
- **Versi / Commit Hash Diinspeksi:** r187 / npm three@0.187.0 (published 2026-10-30T08:09:24Z; dev HEAD 940edbc5bd982d1cd73721d4c156f70a1806bd10 on 2026-11-26T10:45:34Z)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Three.js (`three` on npm) is a general-purpose JavaScript 3D graphics and shader rendering library supporting WebGL 2 and WebGPU renderers, with optional SVG and CSS3D addon renderers. It provides scene graphs, perspective/orthographic cameras, geometries, PBR/custom GLSL/TSL materials, lighting, shadow maps, and animation mixers for i...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Scene-graph architecture: decouples `Scene` hierarchy (`Mesh`, `InstancedMesh`, `BatchedMesh`, `Group`, `Points`), `Camera`, and `Renderer` (`WebGLRenderer` or `WebGPURenderer`). - Modular ES-module entry points: splits core primitives (`src/Three.Core.js`), WebGL2 runtime (`src/Three.js`), WebGPU/TSL nodes (`./webgpu`, `./tsl`), and...
- **Kelebihan Utama (Pros):** - Zero runtime npm dependencies (`dependencies: null` in `package.json`) and permissive MIT license (`Copyright © 2010-2026 three.js authors`). - Extremely mature, actively maintained 3D ecosystem (`r187` published `2026-10-30`, `dev` commits as recent as `2026-11-26`) with `I...
- **Kekurangan / Risiko (Cons):** - Massive browser payload when used without a bundler/tree-shaking: `three.module.min.js` (392,177 B raw / 89,918 B gz) imports `./three.core.js` / `three.core.min.js` (422,062 B raw / 106,490 B gz), totaling 814,239 B (~795 KB) minified uncompressed and 196,408 B (~192 KB) gz...
- **Alasan Keputusan Final:** Maintain `REJECT`. Source, npm registry, and CDN inspection confirm that `three@0.187.0` (`r187`) imposes a ~795 KB raw (~192 KB gzipped) dual-file ESM payload (`three.module.min.js` + `three.core.min.js`), requires `<script type="module">` / `importmap` or a bundler that Auto Cuan intentionally avoids, deprecates CJS (`THREE_CJS_DEPRE...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/053_mrdoob_three_js.md)

#### #054 — tsparticles/tsparticles
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/tsparticles/tsparticles
- **URL Kanonik / Sumber Riset:** Read root package.json, LICENSE, README.md, markdown/Options.md, and markdown/Options/Plugins/Motion.md on main. Inspected TypeScript source files: engine/sr...
- **Versi / Commit Hash Diinspeksi:** v4.6.0 (npm 4.6.0 published 2026-11-13T19:43:40.772Z; tag a79021e283814af1b49de5734b30804aded47c6a; main HEAD 814efd3b661df2e0594168430926331ff753a0e6)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** TypeScript/JavaScript 2D Canvas/OffscreenCanvas particle animation engine (tsparticles, @tsparticles/engine, @tsparticles/slim, @tsparticles/all) for decorative animated backgrounds, confetti, fireworks, snow, linked node meshes, emitters, and pointer-driven particle interactivity across Vanilla JS and major frontend frameworks.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Modular plugin-first micro-package architecture where @tsparticles/engine supplies Engine/Container lifecycle and PluginManager while every shape, updater, interaction, preset, and plugin registers explicitly via load*(engine). Provides progressive bundle tiers (@tsparticles/engine -> @tsparticles/basic -> @tsparticles/slim -> tspartic...
- **Kelebihan Utama (Pros):** Actively maintained v4.6.0 monorepo (published 2026-11-13; 2.25M monthly npm downloads on @tsparticles/engine) with clean MIT licensing and zero third-party runtime dependencies in @tsparticles/engine. Offers better browser-resource discipline than legacy particles.js via Offs...
- **Kekurangan / Risiko (Cons):** Purely decorative canvas effect engine with zero utility for financial charting, screener tables, or workflow state transitions. Default continuous requestAnimationFrame loop (fpsLimit 120) and 8-layer redraws consume client CPU/GPU/battery without conveying data. Large modula...
- **Alasan Keputusan Final:** Maintain REJECT. Despite clean MIT licensing, active v4.6.0 maintenance, OffscreenCanvas support, and a prefers-reduced-motion plugin, tsparticles solves a strictly decorative particle/confetti problem that is explicitly prohibited by DESIGN.md §1, §2.1, §2.7, §51, §66, §68 and antislop-ui. Adopting it would add 166-423 KB of unused ru...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/054_tsparticles_tsparticles.md)

#### #055 — floating-ui/floating-ui
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/floating-ui/floating-ui
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json`, `LICENSE`, `packages/dom/package.json`, `packages/core/package.json` from `floating-ui/floating-ui`. - Source modules read dir...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `c3042f1f37d96dfadff1d8894daa31e120d89ed4` ; `@floating-ui/dom@1.8.0` (`@floating-ui/core@1.8.0`, `@floating-ui/utils@0.2.12`) ; compared against `D:\auto-cuan-2\public\vendor\floating-ui.dom.umd...
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADOPT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** Library posisi elemen melayang (anchoring engine) berlatensi rendah dan *framework-agnostic* untuk memosisikan tooltip, popover, dropdown, context menu, danfloating bar terhadap elemen referensi sambil menghindari viewport clipping dan collision secara deterministik.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Memisahkan secara tegas *collision-aware geometric positioning* (`computePosition` di `@floating-ui/core` + DOM adapter `@floating-ui/dom`) dari UI framework maupun animasi. Setiap transformasi koordinat berjalan lewat pipeline *middleware* eksplisit (`offset`, `flip`, `shift`, `size`, `arrow`, `hide`), sementara pelacakan scroll/resiz...
- **Kelebihan Utama (Pros):** - Sangat ringan (~`22.6 KB` raw / standalone all-in-one UMD di `D:\auto-cuan-2\public\vendor\floating-ui.dom.umd.min.js`; zero external runtime deps di luar `@floating-ui/core`/`utils`). - Virtual element support (`{ getBoundingClientRect }`) memungkinkan popover Chart Worksta...
- **Kekurangan / Risiko (Cons):** - `@floating-ui/dom` hanya menghitung koordinat `x`, `y`, `placement`, dan `middlewareData` - tidak menyediakan focus-trap, keyboard Esc/Arrow navigation, atau `aria-expanded` state management (harus tetap dipasangkan dengan `focus-trap` / handler DOM Auto-Cuan). - Peringatan ...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN DENGAN AUDIT WIRING 4R). `@floating-ui/dom` berlisensi MIT sudah ter-vendor di `D:\auto-cuan-2\public\vendor\floating-ui.dom.umd.min.js` (`22,596 B`) dan dibungkus helper `window.AutoCuanV7Motion.positionPopover` (`v7-motion-shell.js:248`). Namun untuk Fase 3R/4R, implementasi harus diperbaiki agar: (1) mengembal... | Resolusi Fase 3R–6: Floating UI core + DOM v1.8.0 (MIT) UMD bundles for Pasar BEI popover & indicator/drawer positioning
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Floating UI core + DOM v1.8.0 (MIT) UMD bundles for Pasar BEI popover & indicator/drawer positioning (`public/vendor/floating-ui.core.umd.min.js; public/vendor/floating-ui.dom.umd.min.js; public/app.html; NOTICE (#4)`)
- **Bukti Verifikasi / Catatan:** public/app.html L170-171; NOTICE #4; Chrome E2E popover checks

#### #056 — focus-trap/focus-trap
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/focus-trap/focus-trap
- **URL Kanonik / Sumber Riset:** Read upstream README.md (662 lines), package.json, LICENSE, CHANGELOG.md (v8.0.0–v8.2.6), index.js, and index.d.ts from raw.githubusercontent.com/focus-trap/...
- **Versi / Commit Hash Diinspeksi:** 8.2.6 (published 2026-11-22T00:36:35.215Z, dep: tabbable@^6.5.2)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** focus-trap is a lightweight vanilla JavaScript library that traps keyboard focus (Tab / Shift+Tab), pointer clicks, and Escape dismissal inside one or more DOM container nodes for accessible dialogs, drawers, popovers, and modal sheets, and restores focus to the triggering element on deactivation. It delegates tabbable/focusable elemen...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Headless, framework-agnostic vanilla DOM primitive with zero visual styling or DOM structure assumptions. Enforces a LIFO trap stack (one active listener set at a time; opening a nested trap auto-pauses the parent trap and resumes it on close), declarative option overrides (initialFocus, fallbackFocus, setReturnFocus, escapeDeactivates...
- **Kelebihan Utama (Pros):** • Handles hard accessibility edge cases that hand-rolled traps miss: nested trap stacks (internalTrapStack / custom trapStack), dynamic DOM removal of the currently focused node via MutationObserver (fixed through v8.2.0/v8.2.3), async fade-in/out animations via checkCanFocusT...
- **Kekurangan / Risiko (Cons):** • CRITICAL UMD GOTCHA: Per README.md and verified in dist/focus-trap.umd.min.js, the UMD build does NOT bundle tabbable and expects global window.tabbable loaded BEFORE focus-trap.umd.min.js. Missing tabbable causes trap.activate() to throw TypeError: Cannot read properties of...
- **Alasan Keputusan Final:** Confirm ADOPT. `focus-trap@8.2.6` + `tabbable@6.5.2` provides battle-tested, MIT-licensed, ~7.5 KB gzipped keyboard containment, nested modal stacking, dynamic DOM focus recovery, and `isolateSubtrees` (`aria-hidden`/`inert`) that hand-rolled `querySelectorAll` loops cannot match. Crucially, this audit uncovered that `D:\auto-cuan-2` a... | Resolusi Fase 3R–6: Focus Trap v8.2.6 + Tabbable v6.5.2 (MIT) UMD bundles for accessible Ctrl+K palette, modals, and mobile nav drawer
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Focus Trap v8.2.6 + Tabbable v6.5.2 (MIT) UMD bundles for accessible Ctrl+K palette, modals, and mobile nav drawer (`public/vendor/focus-trap.umd.min.js; public/vendor/tabbable.umd.min.js; public/app.html; public/landing.html; public/js/app.js; NOTICE (#5)`)
- **Bukti Verifikasi / Catatan:** public/landing.html L682-683; public/app.html L172-173; axe-core 0 critical/serious

#### #057 — ssleptsov/ninja-keys
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/ssleptsov/ninja-keys
- **URL Kanonik / Sumber Riset:** Read README.md, LICENSE, package.json (npm v1.2.2 and repo main), rollup.config.js, and TypeScript source files src/ninja-keys.ts, src/ninja-action.ts, src/n...
- **Versi / Commit Hash Diinspeksi:** v1.2.2 (npm gitHead c10b98a; repo HEAD 8a47b20)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`DEMO_TESTED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Framework-independent <ninja-keys> Web Component providing a Cmd/Ctrl+K command palette modal with keyboard navigation, nested submenu/breadcrumb drill-down, section grouping, and automatic hotkey registration. Built with Lit 2 for Vanilla JS, React, Vue, and Svelte sites without requiring a framework wrapper.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Shadow DOM encapsulation via LitElement custom elements (<ninja-keys>, <ninja-header>, <ninja-action>) themed through --ninja-* CSS variables and ::part() selectors (actions-list, ninja-action, ninja-selected, ninja-input, ninja-input-wrapper). Supports flat parent/children ID links or nested action trees, plus dark mode via explicit ....
- **Kelebihan Utama (Pros):** - Clean nested submenu navigation with clickable breadcrumb pills and Backspace-to-parent when the search input is empty. - Automatic global hotkey registration per action and visual <kbd> badge rendering (split or joined via hotKeysJoinedView). - CSS variable theming (--ninja...
- **Kekurangan / Risiko (Cons):** - Stale upstream: npm v1.2.2 published 2022-07-01 (4+ years unmaintained), pinned to lit@2.2.6, hotkeys-js@3.8.7, and legacy @material/mwc-icon@0.25.3. - Unescaped regex search bug in src/ninja-keys.ts:370 (`new RegExp(this._search, 'gi')`) throws SyntaxError on regex metachar...
- **Alasan Keputusan Final:** Confirm REJECT. Source audit and live-demo testing verify ninja-keys@1.2.2 is 4+ years unmaintained (2022-07-01), bundles a heavy Lit 2 + @material/mwc-icon + hotkeys-js stack (~47.7 KB raw / ~16.0 KB gzip), crashes on unescaped regex characters in search, uses unsafeHTML for icons, omits WAI-ARIA dialog/listbox attributes and focus tr...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/057_ssleptsov_ninja_keys.md)

#### #058 — barvian/number-flow
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/barvian/number-flow
- **URL Kanonik / Sumber Riset:** - Read upstream `barvian/number-flow` files on `main`: `package.json`, `LICENSE`, `README.md`, `packages/number-flow/package.json`, `src/index.ts`, `src/lite...
- **Versi / Commit Hash Diinspeksi:** number-flow@0.6.2 (tag cdf7c34cd3e113f7ffbdc826088b9d5f82634c; repo HEAD c5906cf35c86583e756a6b91e043291c10b416e0)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT + ADAPT PATTERN`** (`ADOPT_BUNDLE_AND_ADAPT`)
- **Ringkasan Fungsi & Hasil Riset:** barvian/number-flow is a dependency-light Web Component (`<number-flow>` and `<number-flow-group>`) by Maxwell Barvian that smoothly transitions and formats numeric changes like an odometer using `Intl.NumberFormat` and the Web Animations API. Auto-Cuan already vendors `number-flow@0.6.2` under `public/vendor/number-flow-0.6.2/` and wr...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Native-first Web Component (`<number-flow>`) with Shadow DOM encapsulation, `ElementInternals` (`role="img"` / exact `aria-label` in upstream), and `Intl.NumberFormat.formatToParts` locale parity. - Progressive & motion-safe: respects `prefers-reduced-motion: reduce`, exposes `canAnimate` feature-detection, and supports `trend` (`+1`...
- **Kelebihan Utama (Pros):** - Silky, hardware-composited digit odometer + layout-shift (`dx`) transitions with full `Intl.NumberFormat('id-ID')` support (`Rp`, `%`, decimal/grouping parity with static text). - Tiny self-hosted footprint: entire `public/vendor/number-flow-0.6.2/` directory is `25,211` byt...
- **Kekurangan / Risiko (Cons):** - Requires modern CSS features (`CSS.registerProperty`, CSS `mod()`, and WAAPI `linear(...)` easing) for animation (`canAnimate`); older browsers fall back cleanly only if wrapped (which `AutoCuanNumeric` already handles via `dataset.numberFlow='fallback'`). - Unsuitable for h...
- **Alasan Keputusan Final:** Keep **ADAPT_PATTERN** rather than raw `ADOPT` or `REJECT`: Auto-Cuan already vendors the exact latest `number-flow@0.6.2` MIT release (`25.2 KB` across 8 files with SHA-256 provenance verification) and wraps it via `public/number-flow-runtime.js` (`AutoCuanNumeric`) + `public/number-flow.css`. The adapted wrapper adds critical financi... | Resolusi Fase 3R–6: NumberFlow v0.6.2 (MIT) self-hosted package for Money Sheet / legacy KPI transitions + lightweight id-ID micro-tween pattern on Landing calculator
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** NumberFlow v0.6.2 (MIT) self-hosted package for Money Sheet / legacy KPI transitions + lightweight id-ID micro-tween pattern on Landing calculator (`public/vendor/number-flow-0.6.2/*; public/number-flow-runtime.js; public/number-flow.css; NOTICE (#7); public/js/landing.js`)
- **Bukti Verifikasi / Catatan:** NOTICE #7; tools/test-workspace-detail.py; tools/benchmark-static-assets.js

#### #059 — lucide-icons/lucide
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/lucide-icons/lucide
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json`, `LICENSE`, `packages/lucide/package.json` from `lucide-icons/lucide`. - Source modules directly read: `packages/lucide/src/cre...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `d943a98174789f29e41ca51faa4d4f547106529d` ; npm `lucide@1.81.0` ; compared against `D:\auto-cuan-2\public\ac-icons.js` (`88` lines, `27` built-in SVG glyphs) and `D:\trawangan-main\package.json` (...
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN_SVG`)
- **Ringkasan Fungsi & Hasil Riset:** Toolkit ikon vektor SVG open-source (*fork* komunitas dari Feather Icons) yang menyediakan 1.600+ ikon garis (stroke 2px pada grid `24x24`) untuk antarmuka web modern, Figma, dan paket framework/vanilla JS dengan keseragaman optis dan atribut SVG bersih.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Konsistensi garis tunggal pada grid `24x24` (`fill="none"`, `stroke="currentColor"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), penggunaan `aria-hidden="true"` untuk ikon dekoratif vs `role="img"` / `aria-label` untuk tombol khusus ikon, serta hidrasi `<i data-lucide="...">` terpusat ke inline SVG yang mewarisi warna teks (`...
- **Kelebihan Utama (Pros):** - Katalog sangat lengkap (>1.600 ikon UI & finansial: candle/chart, filter, sliders, layers, crosshairs, eye/eye-off, shield, clock, refresh, external-link) yang cocok untuk mengisi ikon *missing* di Chart toolbar, auth password toggle (`&#128065;` di `index.html:797,870,879` ...
- **Kekurangan / Risiko (Cons):** - Mengimpor paket penuh UMD/npm `lucide@1.81.0` (`unpackedSize: 25,011,265 B`, `4,274` file) ke SPA tanpa bundler atau me-vendor ratusan KB kamus ikon yang tidak terpakai akan menghamburkan bandwidth dan waktu parse mobile. - Default `stroke-width: 2` sedikit lebih tebal darip...
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERTAHANKAN & DIPERKUAT). Pemeriksaan source code `lucide@1.81.0` dan `D:\auto-cuan-2\public\ac-icons.js` membuktikan keduanya menggunakan arsitektur konseptual yang sama persis (`viewBox="0 0 24 24"`, `stroke="currentColor"`, atribut data hidrasi). Menginstal paket npm/UMD penuh `lucide` (`25 MB` unpacked) akan memb... | Resolusi Fase 3R–6: Uniform 1.75px stroke inline vector icon system in public/js/icons.js (0 Lucide npm dep; 0 emoji UI buttons)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Uniform 1.75px stroke inline vector icon system in public/js/icons.js (0 Lucide npm dep; 0 emoji UI buttons) (`public/js/icons.js`)
- **Bukti Verifikasi / Catatan:** test/v7-4ra-foundation.test.js; DS-COMP-002

#### #060 — tabler/tabler-icons
- **Kategori Katalog:** Motion and UX
- **URL Utama:** https://github.com/tabler/tabler-icons
- **URL Kanonik / Sumber Riset:** Reviewed upstream main repo files via raw.githubusercontent.com (package.json, LICENSE, README.md, .build/helpers.mjs, .build/validate-icons.mjs, packages/ic...
- **Versi / Commit Hash Diinspeksi:** v3.53.0 (main @ a1422751964ae9c7d9acb5c8d9a7a9c1ff0f8192)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Tabler Icons (tabler/tabler-icons) is an open-source MIT-licensed icon library providing 6,563 SVG icons (5,509 outline and 1,054 filled variants) built on a 24x24 pixel grid with a default 2px stroke. It distributes raw SVG files, SVG sprites, a CSS/WOFF2 webfont, PNG/PDF/EPS static assets, and tree-shakeable framework packages (React...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Every outline icon enforces a uniform 24x24 viewBox, fill="none", stroke="currentColor", stroke-width="2", stroke-linecap="round", and stroke-linejoin="round" via .build/helpers.mjs (iconTemplate), while filled icons use fill="currentColor" without strokes. Icons embed a hidden blank bounding path (<path stroke="none" d="M0 0h24v24H0z"...
- **Kelebihan Utama (Pros):** Massive 6,563-icon catalog across 41 categories (including Charts, Currencies, Buildings, Arrows, Document, System) with financial glyphs like chart-candle already present. Zero runtime dependencies in @tabler/icons and clean MIT licensing (Copyright Paweł Kuna). Flexible stro...
- **Kekurangan / Risiko (Cons):** Monolithic assets are very heavy when not tree-shaken by a bundler: tabler-sprite.svg is 2,083,097 bytes (~2.08 MB), tabler-sprite-nostroke.svg is 1,989,444 bytes (~1.99 MB), and the webfont pair (tabler-icons.min.css + tabler-icons.woff2) totals 783,655 bytes (~784 KB) for 6,...
- **Alasan Keputusan Final:** Confirmed REJECT. Direct code inspection verified that Auto-Cuan already ships a purpose-built, zero-dependency 27-icon system in public/ac-icons.js (1.7px stroke, round caps/joins, <i data-ac-icon> hydrator) used by public/ac-states.js and mirrored in public/index.html sidebar markup, while DESIGN.md §60 explicitly forbids mixing icon...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/060_tabler_tabler_icons.md)

### Kelompok: Chart and Data

#### #061 — tradingview/lightweight-charts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/tradingview/lightweight-charts
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json`, `LICENSE` (`Apache-2.0`), `NOTICE` (`TradingView Lightweight Charts™ Copyright (c) 2025 TradingView, Inc.`), `src/index.ts` (2...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `dbd6ae7831fe9496996794687206bc5fc212afa7` ; npm `lightweight-charts@5.3.0` (`fancy-canvas@2.1.0`) ; exact match with local `public/vendor/lightweight-charts.standalone.production.js` (`198,600 B`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `PILOT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** Engine HTML5 Canvas 2D charting finansial paling ramping dan cepat untuk web modern (candlestick, bar, line, area, baseline, histogram, custom series plugin, watermark, dan *multi-pane* terintegrasi di v5) dengan ukuran bundle minimal dan lisensi Apache-2.0.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Canvas rendering berbasis koordinat piksel ter-snap (`fancy-canvas` DPI-aware), pemisahan antara seri data inti (`addSeries(CandlestickSeries, ...)`), plugin/primitive ekstensibel (`ISeriesPrimitive`, `createSeriesMarkers`, watermark plugin), dan dukungan native **v5 Multi-Pane (`addPane()`, `panes()`, `removePane()`, `swapPanes()`)** ...
- **Kelebihan Utama (Pros):** - Sudah menjadi *incumbent* Auto Cuan dengan bundle exact `198,600 B` raw (`lightweight-charts.standalone.production.js` v5.3.0), nol runtime dependency selain `fancy-canvas` yang sudah ter-bundle di dalam UMD. - Kualitas visual & responsivitas pan/zoom 60fps sangat bersih (`r...
- **Kekurangan / Risiko (Cons):** - Tidak membawa *drawing tools* interaktif siap pakai (trendline, brush, rectangle, Fibonacci) atau 30+ indikator siap pakai secara *out-of-the-box* seperti KLineChart v10 (`#062`), sehingga Auto Cuan tetap harus memelihara/memperkuat modul `chart-drawing-tools.js` dan `chart-...
- **Alasan Keputusan Final:** `PILOT` (DIPERTAHANKAN - HEAD-TO-HEAD DI FASE 3R LAB VS `#062 KLineChart`). Meskipun LWC v5.3.0 (`198,600 B`) sudah ter-vendor di `public/vendor/` dan selaras 100% dengan `lib/chart-core/` + `Apache-2.0`, audit pasca-4D menunjukkan implementasi 4A–4D belum benar-benar memanfaatkan `addPane()` multi-pane v5, masih terkunci pada interval... | Resolusi Fase 3R–6: Primary Chart Workstation candlestick/indicator/priceLine engine (Lightweight Charts v5.x Apache-2.0, winner of Phase 3R Pilot)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Primary Chart Workstation candlestick/indicator/priceLine engine (Lightweight Charts v5.x Apache-2.0, winner of Phase 3R Pilot) (`public/vendor/lightweight-charts-v5.min.js; public/vendor/lightweight-charts.standalone.production.js; public/js/vendor-loader.js; public/js/chart/workstation-controller.js; NOTICE (#1)`)
- **Bukti Verifikasi / Catatan:** test/v7-4rb-integration.test.js; test/v7-phase6-r6f-verification.test.js; phase6_deep_chart_audit.js (39+ pass)

#### #062 — klinecharts/KLineChart
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/klinecharts/KLineChart
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json`, `LICENSE` (`Apache-2.0`), `src/index.ts` (6,940 B), and `src/Chart.ts` (46,760 B) from `klinecharts/KLineChart`. - Verified `n...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `4a67cb9c0ac5395b0f0c65197ba5c1230b09cda0` ; npm `klinecharts@10.1.1`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `PILOT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `REJECT (Superseded After Pilot)`** (`PILOT_BENCHMARKED_REJECTED_PROD`)
- **Ringkasan Fungsi & Hasil Riset:** Library candlestick/K-line Canvas HTML5 nol-dependensi dengan sistem *multi-pane* bawaan, puluhan indikator teknikal built-in + custom indicator registry, overlay/drawing tools lengkap (trendline, channel, Fibonacci, annotation), tooltip data OHLC terintegrasi, dan dukungan gesture sentuh mobile out-of-the-box.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Arsitektur *Chart + Pane + Axis + Overlay + Indicator* bertingkat di `Chart.ts`: seluruh kebutuhan standar terminal trading (pembuatan sub-pane otomatis via `createIndicator(..., isStack, paneOptions)`, garis gambar interaktif dengan titik jangkar seret, mode crosshair/tooltip, dan sinkronisasi zoom/scroll) disediakan langsung pada int...
- **Kelebihan Utama (Pros):** - **Out-of-the-box multi-pane + drawing + magnet + OHLC tooltip:** Menjawab hampir seluruh keluhan ergonomi Chart Workstation Auto Cuan secara native (pane terpisah untuk Volume/RSI/MACD, legend nilai indikator di sudut kiri tiap pane, Fibo & ray drawing dengan magnet candle)....
- **Kekurangan / Risiko (Cons):** - Migrasi engine dari LWC ke KLineChart berarti seluruh kode adaptor di `public/chart-workstation.js` (4,045 baris) dan visualisasi 17 detektor `lib/chart-core/` (SMC Order Block, Harmonic XABCD, ZigZag, Supply/Demand, Fibo, Trading Plan box) harus ditulis ulang ke `registerOv...
- **Alasan Keputusan Final:** `PILOT` (DIPERTAHANKAN - HEAD-TO-HEAD DI FASE 3R LAB VS `#061 LWC v5.3.0`). Visual inspection atas `preview.klinecharts.com` dan pemeriksaan UMD bundle v10.1.1 (`240,253 B`, Apache-2.0, `0` runtime deps) memvalidasi bahwa KLineChart mengungguli LWC pada kelengkapan *built-in multi-pane*, *legend*, *magnet*, dan *drawing tools* langsung... | Resolusi Fase 3R–6: Head-to-head Chart Pilot vs LWC v5.3.0 in Phase 3R Lab (rejected from prod public/vendor due to EMA sub-pane splitting & label stacking; retained only in lab archive)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Head-to-head Chart Pilot vs LWC v5.3.0 in Phase 3R Lab (rejected from prod public/vendor due to EMA sub-pane splitting & label stacking; retained only in lab archive) (`Evaluated in D:/auto-cuan-v7-lab/ & D:/AUTO_CUAN_V7_PLANNING/FASE_3R_DESIGN_LAB/; NOT in D:/auto-cuan-4ra/public/vendor/`)
- **Bukti Verifikasi / Catatan:** DESIGN_ARCHIVE_FASE5.md DS-3RB-08 & DS-3RBR-08

#### #063 — Pendia/OpenAlgo-Charts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/Pendia/OpenAlgo-Charts
- **URL Kanonik / Sumber Riset:** https://github.com/Pendia/OpenAlgo-Charts (homepage mengarah ke upstream baru `https://github.com/marketcalls/openalgo-charts`, HTTP 200)
- **Versi / Commit Hash Diinspeksi:** `Pendia/OpenAlgo-Charts` `master` @ `be7418e960b7fcdeeaa8f68a845ca463055a7cb3` (`v2.3.2` per `package.json`); npm latest `openalgo-charts@2.7.5` (`upstream` `https://github.com/marketcalls/openalgo-charts` `200 OK`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Engine HTML5 Canvas & tier opsional WebGL2 buatan tim OpenAlgo untuk membuat terminal trading penuh dengan klaim 102 indikator built-in, 85 drawing tools, market replay, SVG export, linked grid, dan widget bar siap pakai tanpa dependency npm eksternal.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Strategi *8 lazy-loaded modular tiers* (`base`, `trade`, `transform`, `profile`, `indicators`, `draw`, `webgl`, `widget`) agar inti chart dasar tetap terpisah dari layer order-entry, volume profile, atau toolbar widget; ditambah dukungan ekspor vektor `chart.exportSVG` via serializer `SvgContext`. - Engine inti (`src/index.ts`) merakit...
- **Kelebihan Utama (Pros):** - Zero runtime npm dependencies, Apache-2.0 permissive license, dan arsitektur modular 8-tier untuk proyek berbasis bundler (ESM). - Fitur `SvgContext` untuk ekspor SVG vektor chart dan modul terpisah Volume Profile / Draw / Indicators secara konseptual sangat rapi.
- **Kekurangan / Risiko (Cons):** - **Bundle standalone gemuk (`631,385 B` raw pada npm `2.7.5`):** Di arsitektur vanilla tanpa bundler ES tree-shaking seperti `public/vendor/` Auto Cuan, UMD standalone membengkak menjadi 3.18x LWC v5.3.0 (`198.6 KB`) dan masih sangat muda/berganti kepemilikan repo (`Pendia` `...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan ulang terhadap `Pendia/OpenAlgo-Charts` (`2.3.2`), upstream `marketcalls/openalgo-charts`, dan `openalgo-charts@2.7.5` memverifikasi bahwa ukuran `openalgo-charts.standalone.js` memang `631,385 B` (~3.18x LWC v5.3.0 `198,600 B` dan ~2.63x KLineChart v10 `240,253 B`), sebagian fitur intinya ditujuka...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/063_pendia_openalgo_charts.md)

#### #064 — rohanbeingsocial/candlekit-charts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/rohanbeingsocial/candlekit-charts
- **URL Kanonik / Sumber Riset:** - `README.md` (15,622 B), `package.json` (`0.2.1`), `LICENSE` (`MIT`), and `src/index.ts` (3,217 B) from `rohanbeingsocial/candlekit-charts`. - Deep source i...
- **Versi / Commit Hash Diinspeksi:** `main` @ `1bb3786144cbb11c376b1cd5fd0759c1ff644f51` ; npm `@getcandlekit/charts@0.2.1`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Lapisan unifikasi charting di atas `lightweight-charts` v5 (`@getcandlekit/charts`) yang menggabungkan pengelola grafik, mesin drawing tool (trendline, rectangle, Fibonacci), **measurement ruler Shift-drag (`RulerPrimitive`)**, indikator pluggable, multi-pane indicator controller, dan mesin replay bar historis.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pemisahan rapi antara *headless LWC controller + ISeriesPrimitive plugins* (`src/index.ts` bebas React!) dari optional workspace bindings (`./react`, `./react/workspace`), serta UX penggaris pengukuran harga/bar (`RulerPrimitive.ts`) yang menggambar garis diagonal, kotak arsiran rentang harga, garis putus-putus batas, dan label delta p...
- **Kelebihan Utama (Pros):** - Contoh referensi implementasi nyata `ISeriesPrimitive` LWC v5 yang sangat bersih untuk **Shift-drag Price/Percentage/Bars Ruler (`RulerPrimitive.ts`)** - fitur yang belum dimiliki LWC v5 standar! - Core `src/index.ts` ditulis bebas React dengan lisensi MIT yang sangat permis...
- **Kekurangan / Risiko (Cons):** - Author secara eksplisit menuliskan peringatan di `README.md`: **"Candlekit is a vibe-coded project ... treat it as early-stage software"** (`version: 0.2.1`), dengan banyak optional peer dependency (`oakscriptjs`, `flexlayout-react`, `lightweight-charts-indicators`, `react`)...
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERJELAS DARI `OPSIONAL`). Pemeriksaan langsung terhadap `package.json` dan `src/measurement/RulerPrimitive.ts` mengonfirmasi bahwa menginstal package `@getcandlekit/charts@0.2.1` tidak layak (software *early-stage* `"vibe-coded"`, peer React/flexlayout opsional, non-UMD), namun **desain `RulerPrimitive` di atas LWC ... | Resolusi Fase 3R–6: Clean candle tooltip & lightweight viewport interaction cues adapted inside workstation-controller.js
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Clean candle tooltip & lightweight viewport interaction cues adapted inside workstation-controller.js (`public/js/chart/workstation-controller.js`)
- **Bukti Verifikasi / Catatan:** FASE_2R_RESEARCH_RECOVERY & Chart Workstation stress audit

#### #065 — Pairlens/fast-financial-charts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/Pairlens/fast-financial-charts
- **URL Kanonik / Sumber Riset:** - `README.md` (11,082 B), `package.json` (`2.2.0`), `LICENSE` (`MIT`), `src/index.ts` (704 B), and `src/core/engine/chart-engine.ts` (128,667 B header & impo...
- **Versi / Commit Hash Diinspeksi:** `main` @ `242d1b4188ee85f44d12da161ecea4e83877def5` ; npm `@pairlens/fast-financial-charts@2.2.0`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Engine chart finansial headless berbasis hybrid WebGL2 + Canvas 2D dengan 90 indikator berbasis Web Worker, 42 drawing tools, multi-pane layout, dan 52 skema kontrol MCP AI (`@pairlens/fast-financial-charts`) yang diekstrak dari aplikasi terminal Pairlens.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pemisahan GPU *hot-path* untuk bar seri masif (WebGL2 uniform pan/zoom + Web Worker indicator computation + multi-pass Canvas 2D overlay untuk grid/drawings/text), serta penyediaan *viewport slicer* deterministik (`src/core/data/viewport-slicer.ts`) untuk merendering hanya bar yang terlihat di jendela waktu. - `ChartEngine` (`src/core/...
- **Kelebihan Utama (Pros):** - Arsitektur performa tinggi (WebGL2 GPU uniforms + Web Worker off-main-thread calculation) yang menarik untuk stream tick kripto milidetik. - Lisensi MIT murni tanpa pembatasan watermark/brand.
- **Kekurangan / Risiko (Cons):** - **Risiko WebGL2 context loss & fragmentasi driver Android/headless:** Untuk pengguna saham BEI pada umumnya (`200–2000` bar EOD atau `1H/15m` intraday harian, bukan ratusan ribu tick kripto per detik), WebGL2 + shader fallback justru menambah kompleksitas GPU context loss, p...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan langsung kode sumber `2.2.0` (`src/core/engine/chart-engine.ts` 128 KB, package `3.86 MB` unpacked / `1,352` files, ESM/React>=19 oriented, zero browser UMD bundle) mengonfirmasi bahwa WebGL2 + Web Worker 90-indicator architecture adalah *overkill* dan rentan *WebGL context loss* pada mobile/headle...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/065_pairlens_fast_financial_charts.md)

#### #066 — apache/echarts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/apache/echarts
- **URL Kanonik / Sumber Riset:** - `README.md`, `package.json` (`6.1.0`), `LICENSE` (`Apache-2.0`), `NOTICE` (`Copyright 2017-2026 The Apache Software Foundation`), `src/echarts.all.ts` (8,0...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `34f4d927eafe251f26f63afd3aeefa30f2feba30` ; npm `echarts@6.1.0` (`zrender@6.1.0`, `tslib@2.3.0`) ; compared against `D:\auto-cuan-2\public\vendor\echarts-custom.min.js` (`608,655 B` raw / ~`203....
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** Library visualisasi analitik HTML5 Canvas & SVG berkapasitas besar (*Apache Top-Level Project*) yang menyediakan bar, line, scatter, heatmap, treemap, sunburst, radar, boxplot, parallel coordinates, `dataZoom`, `visualMap`, serta interaksi *hover/emphasis/select* tingkat enterprise.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Sistem deklaratif berbasis satu objek opsi JSON (`chart.setOption(option)`), pemisahan rendering engine ZRender (`canvas` atau `svg`), dan **tree-shaking registrasi eksplisit** (`use([CanvasRenderer, TreemapChart, HeatmapChart, BarChart, ...])` seperti di `src/echarts.all.ts`) agar aplikasi produksi hanya membawa modul grafik yang dibu...
- **Kelebihan Utama (Pros):** - **Dominasi chart non-candlestick padat:** Treemap hierarkis 11 sektor BEI, Heatmap korelasi/aliran broker, Stacked/Grouped Financial 8 Kuartal (`formatFinancialCompact` T/M), Distribution Histogram Market Breadth, dan Scatter Risk-vs-Return sangat siap pakai & interaktif. - ...
- **Kekurangan / Risiko (Cons):** - Build penuh (`1,121,883 B` raw) terlampau besar; tim wajib menjaga konfigurasi tree-shaking agar tidak ter-regresi ke full bundle. - Untuk grafik harga candlestick interaktif ber-drawing/panning-cepat (LWC/KLineChart), UX zoom/crosshair candlestick ECharts standar kalah luwe...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN DENGAN AUDIT WIRING 4R). Apache ECharts `6.1.0` berlisensi Apache-2.0 adalah standar terbaik untuk chart non-candlestick Auto Cuan dan sudah dibundle secara custom (`608,655 B` vs `1,121,883 B` full) beserta lazy loader di Kloter 4C. Tugas di Fase 3R/4R adalah memastikan `ResizeObserver` sinkron dengan toggle sid... | Resolusi Fase 3R–6: Apache ECharts 6.x custom bundle (608 KB, Apache-2.0) lazy-loaded for IHSG breadth, Sektor Hot, Portfolio allocation, Financial 8Q, and Strategy Lab equity/drawdown charts
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Apache ECharts 6.x custom bundle (608 KB, Apache-2.0) lazy-loaded for IHSG breadth, Sektor Hot, Portfolio allocation, Financial 8Q, and Strategy Lab equity/drawdown charts (`public/vendor/echarts-custom.min.js; public/js/vendor-loader.js; public/js/modules/dashboard-desk.js; portfolio-workspace.js; ranking-financial-structure.js; sector-bandar.js; strategy-lab.js; NOTICE (#2)`)
- **Bukti Verifikasi / Catatan:** v7-4rc-modules.test.js; v7-4re-cp2-trackrecord-backtest.test.js; v7-phase5b-e2e.test.js

#### #067 — chartjs/Chart.js
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/chartjs/Chart.js
- **URL Kanonik / Sumber Riset:** - `README.md` (2,605 B), `package.json` (`4.6.2`), and `LICENSE.md` (`MIT`) from `chartjs/Chart.js`. - Verified `chart.js@4.6.2` npm metadata (`unpackedSize:...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `02882d0d50c9ef0b6a301a80d06a562aba4660bd` ; npm `chart.js@4.6.2` (`@kurkle/color ^0.6.6`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Library grafik HTML5 Canvas sederhana untuk line, bar, pie, doughnut, radar, bubble, dan scatter chart umum berbasis konfigurasi objek ringkas dan plugin ekosistem komunitas.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** API imperatif tunggal (`new Chart(ctx, config)`) dengan registrasi komponen tree-shakeable (skala, controller, elemen, tooltip) berbasis HTML5 Canvas 2D dan kurva warna `@kurkle/color`. - Menggunakan satu elemen `<canvas>` per instance, menggambar chart standar (Bar, Line, Pie/Doughnut, Radar) melalui loop animasi easing internal dan h...
- **Kelebihan Utama (Pros):** - Relatif ramping (`212,619 B` UMD) dengan dokumentasi pemula yang ramah dan lisensi MIT. - Cocok bila aplikasi web hanya butuh bar/line sederhana tanpa eksplorasi interaktif mendalam.
- **Kekurangan / Risiko (Cons):** - Kurang kaya untuk kebutuhan riset saham padat: tidak memiliki `Treemap`, `Heatmap`/`Matrix`, `VisualMap`, `DataZoom` sinkron, maupun layout multi-axis finansial native selevel `#066 Apache ECharts`. - Menambah `chart.js` ketika Auto Cuan sudah mengadopsi `#066 Apache ECharts...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan `chart.js@4.6.2` mengonfirmasi ketiadaan komponen native Treemap, Heatmap/Matrix, VisualMap, dan DataZoom tanpa plugin pihak ketiga, sedangkan `#066 Apache ECharts v6.1.0` sudah memenuhi seluruh kebutuhan tersebut serta sudah ter-vendor secara custom (`echarts-custom.min.js`) di Auto Cuan.
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/067_chartjs_chart_js.md)

#### #068 — d3/d3
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/d3/d3
- **URL Kanonik / Sumber Riset:** - `README.md` (1,215 B), `package.json` (`7.9.2`), `LICENSE` (`ISC`, Copyright 2010-2026 Mike Bostock), and `src/index.js` (820 B re-exporting all 30 `d3-*` ...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `7b634fc81455388e8ac4c2f7fbf79b20e16b94a8` ; npm `d3@7.9.2` (30 submodules)
- **Lisensi:** ISC
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Toolkit primitif standar web (DOM, SVG, Canvas, skala matematis, layout hierarki, simulasi force, interpolasi warna, format angka/tanggal, geo, dan shape generator) untuk membangun visualisasi data kustom tingkat rendah tanpa memaksakan template chart kaku.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Komposabilitas sub-modul micro (`d3-scale`, `d3-shape`, `d3-hierarchy`, `d3-array`, `d3-scale-chromatic`) yang memisahkan hitungan matematika/skala data murni (domain -> range) dari lapisan render (SVG/Canvas/DOM). - `src/index.js` menggabungkan 30 modul independen (`d3-array`, `d3-scale`, `d3-shape`, `d3-hierarchy`, `d3-force`, `d3-zo...
- **Kelebihan Utama (Pros):** - Fleksibilitas tak tertandingi untuk diagram kustom bespoke (seperti *bespoke bullet bar*, *sparkline micro-chart*, *Sankey aliran dana* custom, atau skala warna kuantitatif). - Modular (bisa memakai satu micro-package saja seperti `d3-scale` / `d3-shape` ~`5-15 KB`), nol fra...
- **Kekurangan / Risiko (Cons):** - **Biaya boilerplate sangat tinggi:** Membuat tooltip, crosshair, responsivitas resize, legenda, serta hit-testing untuk ratusan titik pada D3 mentah memerlukan ratusan baris kode boilerplate dibandingkan Apache ECharts (`#066`) yang siap pakai dalam satu konfigurasi JSON. - ...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN). Pemeriksaan terhadap `d3@7.9.2`, bundle `280,622 B`, dan galeri visual `ref_d3js_gallery.png` meneguhkan posisi D3 sebagai alat cadangan presisi (*micro bespoke SVG/scale*) dan bukan mesin chart utama (peran chart analitik sudah dimenangkan mutlak oleh `#066 Apache ECharts` dan graph oleh `#081 Cytoscape.js`).
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/068_d3_d3.md)

#### #069 — antvis/G2
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/antvis/G2
- **URL Kanonik / Sumber Riset:** - Verified repo default branch `v5` (`3c36eefd...`) vs legacy `master` (`4.2.12`): read `package.json` on `3c36eefd...` (`@antv/g2@5.4.8`), plus `README.md` ...
- **Versi / Commit Hash Diinspeksi:** Default branch `v5` (`HEAD`) @ `3c36eefd2a15dd8b8603e8b545f1eb001c9ac0b5` ; npm `@antv/g2@5.4.8`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Engine visualisasi berbasis *Grammar of Graphics* buatan Ant Group / AntV (`@antv/g2` v5) untuk merangkai mark statistik, transform data, skala, koordinat, dan interaksi grafis di atas engine render `@antv/g`.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Konsep komposabilitas deklaratif *Grammar of Graphics* (memisahkan Marks, Channels/Encode, Transforms, Scales, Coordinates) dan penyisipan *theme stylesheet* modular di atas engine `@antv/g`. - G2 v5 berjalan dengan menarik rantai paket AntV (`@antv/g` v6, `@antv/g-canvas`, `@antv/component`, `@antv/scale`, `@antv/coord`, `@antv/expr`)...
- **Kelebihan Utama (Pros):** - Model *Grammar of Graphics* kuat untuk eksplorasi statistik/akademik yang kompleks dan berlisensi MIT.
- **Kekurangan / Risiko (Cons):** - **Bundle sangat gemuk (`1,083,414 B` raw / ~`8.83 MB` unpacked / 12 dependensi `@antv/*`):** 1.78x lebih berat dibanding build custom `#066 Apache ECharts` (`608,655 B` raw) tanpa mengungguli ECharts dalam kebutuhan praktis dashboard keuangan BEI. - Dokumentasi dan isu komun...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan pada `@antv/g2@5.4.8` (`3c36eefd...`) membuktikan ukuran UMD `g2.min.js` mencapai `1,083,414 B` dengan 12 sub-dependensi `@antv/*`, hampir 2x ukuran `echarts-custom.min.js` (`608,655 B`) yang sudah terbukti di Auto Cuan dan memiliki dukungan komunitas/dokumentasi internasional lebih baik.
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/069_antvis_g2.md)

#### #070 — d3fc/d3fc
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/d3fc/d3fc
- **URL Kanonik / Sumber Riset:** - `README.md` (8,806 B), `package.json` (monorepo root, devDependency `"d3": "^6.7.0"`), `LICENSE` (`MIT`, Scott Logic Ltd.), and `packages/d3fc/package.json...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `55ee5942a0885ea073838afaaa89eba24cefab15` ; npm `d3fc@15.2.13`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Kumpulan 20 paket komponen visualisasi di atas ekosistem D3 (`@d3fc/d3fc-chart`, `d3fc-series`, `d3fc-discontinuous-scale`, `d3fc-webgl`, `d3fc-technical-indicator`, `d3fc-annotation`) buatan Scott Logic untuk membangun chart finansial dan teknis secara komposisional berbasis D3 data-join & *decorate pattern*.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Konsep *discontinuous time scale* (`d3fc-discontinuous-scale`) untuk melewati jam tutup bursa & hari libur pada sumbu waktu seri harga, serta pola *Decorate* pada SVG/Canvas komponen D3. - `d3fc` harus dimuat **bersama** `d3` (`<script src="d3">` + `<script src="d3fc">` pada `README.md`), mengombinasikan SVG axis/annotation dan WebGL c...
- **Kelebihan Utama (Pros):** - Ide *discontinuous trading-hours scale* elegan untuk grafik saham yang memiliki jeda sesi bursa / akhir pekan (catatan: Lightweight Charts & KLineChart sudah meng-handle bar index logis tanpa celah akhir pekan secara native!). - Lisensi MIT bersih.
- **Kekurangan / Risiko (Cons):** - **Butuh dual bundle (`d3` + `d3fc`):** Harus menanggung `280,622 B` (`d3.min.js`) + `162,296 B` (`d3fc.min.js`) = **`442,918 B` raw**, lebih dari dua kali lipat ukuran LWC v5.3.0 (`198.6 KB`) namun tidak punya drawing tools trading interaktif, crosshair modern, maupun ergono...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan pada `d3fc@15.2.13` mengonfirmasi keharusan memuat `d3` + `d3fc` (`442,918 B` gabungan), dependency tree 20 sub-modul, ekosistem tertahan di sekitar D3 v6/TS lama, serta ketidakmampuannya menyaingi ergonomics, drawing primitives, multi-pane, dan kecepatan render LWC v5.3.0 (`#061`) maupun KLineChar...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/070_d3fc_d3fc.md)

#### #071 — anandanand84/technicalindicators
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/anandanand84/technicalindicators
- **URL Kanonik / Sumber Riset:** - `README.md` (13,222 B), `package.json` (`3.1.0`), `LICENSE` (`MIT`, Copyright 2016 Anand Aravindan), and `src/index.ts` (6,797 B). - Verified npm release t...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `7740f17cf681a2b1ace3009f5f396c14cbadf1f1` ; npm `technicalindicators@3.1.0` (published `2020-03-16T01:15:51.491Z`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Library JavaScript/TypeScript berisi kumpulan rumus indikator teknikal klasik (`SMA`, `EMA`, `WMA`, `WEMA`, `MACD`, `RSI`, `BollingerBands`, `ADX`, `ATR`, `Stochastic`, `VWAP`, `VolumeProfile`, dll.) dan deteksi pola candlestick untuk Node.js maupun browser.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Ekspos dua mode pemanggilan per indikator (`calculate({ values, period })` untuk array batch dan fungsi generator `.nextValue()` berbasis `FixedSizeLinkedList` untuk update bar streaming). - `src/index.ts` meng-compile semua indikator (`SMA`, `EMA`, `WEMA`, `MACD`, `RSI`, `ATR`, `BollingerBands`, dll.) via TypeScript + Babel 6 + Rollup...
- **Kelebihan Utama (Pros):** - Lisensi MIT bersih dan cakupan rumus indikator klasik cukup luas dalam satu paket kecil browser (`53 KB` ES6 build).
- **Kekurangan / Risiko (Cons):** - **Unmaintained sejak 2020 (`v3.1.0` Maret 2020):** Pull request, security/TS audit, dan dependensi stuck di Node 6 era Babel 6; bahkan `@types/node ^6.0.96` masuk ke `dependencies` produksi! - **Risiko deviasi SSOT rumus indikator Auto Cuan:** Mengganti rumus indikator inter...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan registry npm & source `package.json` memverifikasi bahwa `technicalindicators@3.1.0` belum merilis update sejak **16 Maret 2020** (lebih tua 2 tahun dari perkiraan awal), menyertakan `@types/node ^6.0.96` di runtime `dependencies`, dan berisiko memecah konsistensi kalkulasi Wilder RSI/ATR/ADX milik...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/071_anandanand84_technicalindicators.md)

#### #072 — tradex-app/TradeX-chart
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/tradex-app/TradeX-chart
- **URL Kanonik / Sumber Riset:** - `README.md` (5,985 B), `package.json` (`0.158.7`, `"license": "GNU GPL3"`), `LICENSE` (35,149 B - **GNU GENERAL PUBLIC LICENSE Version 3, 29 June 2007**), ...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `ac3d13bac7fe8abe76382dbcd44655ffa5c40b5f` ; npm `tradex-chart@0.158.7`
- **Lisensi:** GPL-3.0
- **Status Evaluasi Arsip:** Fase 2 = `TIDAK` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Web Component chart trading vanilla JS (`<tradex-chart>`) yang mendukung overlay indikator teknikal berbasis `talib-web` (WASM) dan state terpusat untuk aplikasi kripto/saham lintas framework.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Custom HTML Element wrapper (`<tradex-chart>`) dengan arsitektur *state-driven chart configuration* dan pendelegasian hitungan TA ke `talib-web` WASM. - Mendaftarkan `<tradex-chart>` Custom Element yang merender multi-pane ke Canvas menggunakan event manager `mjolnir.js` serta memerlukan pemuatan biner `talib.wasm` eksternal (`talib-we...
- **Kelebihan Utama (Pros):** Tidak memerlukan React/Vue (Custom Element JS murni) dan memiliki arsitektur config state-object yang terstruktur.
- **Kekurangan / Risiko (Cons):** - **HARD BLOCKER LISENSI GNU GPL-3.0:** GPLv3 adalah *strong copyleft* yang mewajibkan karya gabungan/turunan yang didistribusikan ke pengguna browser mengikuti GPL-3.0; melanggar mutlak kebijakan lisensi permisif Auto Cuan (`Apache-2.0 / MIT / ISC only`). - **Bundle sangat ge...
- **Alasan Keputusan Final:** `REJECT` (DITOLAK MUTLAK). Verifikasi langsung pada `LICENSE` (`GNU GENERAL PUBLIC LICENSE Version 3`) dan `package.json` (`"license": "GNU GPL3"`, `1,027,730 B` ES bundle + `talib-web`) mengonfirmasi pelanggaran hard guardrail lisensi copyleft V7 serta pembengkakan bundle 5.2x LWC v5.3.0.
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/072_tradex_app_tradex_chart.md)

#### #073 — project-nv/night-vision
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/project-nv/night-vision
- **URL Kanonik / Sumber Riset:** - `README.md` (2,060 B) and `package.json` (`0.4.0`, `dependencies`: `svelte ^4.2.0`, `moment ^2.29.4`, `hammerjs ^2.0.8`, `hamsterjs`, `lz-string`, `arraysl...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `43081c925d15f988b55c8fbeee01f24d96044de6` ; npm `night-vision@0.4.0` (published `2023-10-23T05:59:33.770Z`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN`)
- **Ringkasan Fungsi & Hasil Riset:** Library charting financial penerus `TradingVueJS` yang dibangun dengan Svelte untuk membuat chart candlestick multi-pane berkustomisasi tinggi, overlay skrip kustom (`NavyJS`), crosshair presisi, dan UI trading gelap berkarakter terminal profesional.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Estetika ergonomi Night/Dark Trading Terminal: tata letak hierarki overlay per pane (memisahkan legend kecil di kiri atas tiap pane dengan kontrol visibility/settings sejajar), grid tipis beropasitas rendah, dan konseptualisasi scriptable overlay (*NavyJS* ideas) tanpa memadati kanvas. - Menerima struktur deklaratif `chart.data = { pan...
- **Kelebihan Utama (Pros):** - Referensi visual & arsitektur data yang bersih untuk *multi-pane chart object model* dan kosmetik mode gelap/kontras garis crosshair. - Lisensi ISC (`package.json` / README mencatat MIT) sehingga aman untuk mempelajari pola desain/hierarki layer-nya.
- **Kekurangan / Risiko (Cons):** - **Stagnan di v0.4.0 sejak Okt 2023:** Roadmap dasar seperti *"Add tool overlays"*, *"Toolbar"*, dan *"Mobile support"* masih berstatus belum tuntas. - **Dependency stack usang & berat untuk vanilla JS:** Membutuhkan `svelte ^4.2.0`, `moment ^2.29.4`, dan `hammerjs ^2.0.8` di...
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERTAHANKAN). Audit kode dan `package.json` membuktikan `night-vision@0.4.0` belum merilis pembaruan sejak **23 Oktober 2023**, masih menunda dukungan mobile/toolbar di roadmap-nya, serta mengikat `svelte ^4.2.0` dan `moment ^2.29.4` - sehingga **dilarang diinstal**. Namun konvensi struktur `panes -> overlays` serta ... | Resolusi Fase 3R–6: Night Research dark obsidian contrast hierarchy & multi-pane border restraint
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Night Research dark obsidian contrast hierarchy & multi-pane border restraint (`public/css/tokens.css ([data-theme="dark"]); public/css/chart-workstation.css`)
- **Bukti Verifikasi / Catatan:** WCAG 2.1 AA dark mode contrast verification

#### #074 — alenjohn05/EquiCharts
- **Kategori Katalog:** Chart and Data
- **URL Utama:** https://github.com/alenjohn05/EquiCharts
- **URL Kanonik / Sumber Riset:** - `README.md` (3,399 B, menyatakan eksplisit *"This library uses kline charts as its core with lots of customizations"*), `package.json` (`equicharts-widget`...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `3b752243a3cc8bb0cb23b28d0e434c9c53518079` (`package.json` `"version": "0.0.0"`, `"private": true`; npm package `equicharts` returned HTTP `404`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Widget chart saham TypeScript yang meniru/memodifikasi KLineChart UI (`solid-js` + `lodash` + `less`) sebagai antarmuka charting web.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Contoh pembungkus UI (*Chart Pro Widget*) berbasis `klinecharts` dengan sidebar overlay/period/locale bawaan menggunakan SolidJS dan stylesheet LESS - konseptualnya persis sama dengan KLineChart Pro resmi milik `#062 klinecharts`. - Proyek me-rebrand API `klinecharts` ke workspace internal (`equicharts`) dan membungkus UI-nya dengan `s...
- **Kelebihan Utama (Pros):** Memperlihatkan tata letak tombol overlay & switcher Heikin-Ashi/area chart di atas inti berbasis KLineChart di bawah Apache-2.0.
- **Kekurangan / Risiko (Cons):** - **Fork tidak resmi & tidak dipublikasikan (`private: true`, npm 404):** Mengandalkan inti lama KLineChart yang di-rename, ditambah dependensi `solid-js ^1.8.19` + `lodash` + `less` tanpa jaminan pemeliharaan jangka panjang maupun keamanan. - Tidak kompatibel dengan vanilla H...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan langsung `README.md` & `package.json` mengungkap `EquiCharts` hanyalah modifikasi pribadi di atas inti `KLineChart` yang diikat ke `solid-js ^1.8.19` + `lodash` + `less`, berstatus `"private": true` (`0.0.0`) dan `404` di npm. Jika Auto Cuan memilih jalur KLineChart di Fase 3R/4R, langsung gunakan ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/074_alenjohn05_equicharts.md)

### Kelompok: Tables and Networks

#### #075 — tabulator-tables/tabulator
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/tabulator-tables/tabulator
- **URL Kanonik / Sumber Riset:** - `README.md` (3,304 B), `package.json` (`6.7.1`, `"dependencies": {}` zero runtime deps), `LICENSE` (`MIT`, Copyright 2015-2026 Oli Folkerd), and `src/js/co...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `c9137dae3da7b96ed141a06f86d5e46ba21bb7d2` ; npm `tabulator-tables@6.7.1` (published `2026-10-22`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `PILOT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE_OPTIONAL_LOADER`)
- **Ringkasan Fungsi & Hasil Riset:** Library tabel interaktif vanilla JS berarsitektur modular dengan *Vertical/Horizontal Virtual DOM*, sorting/multi-column sorting, header filters, frozen columns, formatter kustom, keyboard navigation, pengelompokan (*row grouping*), serta dukungan export CSV/JSON tanpa ketergantungan framework eksternal.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Virtualisasi DOM dua arah bawaan (`RowManager` & `vdomHoz`), modularitas opsional (`ModuleBinder` memungkinkan tree-shaking modul yang hanya dibutuhkan), pemisahan fungsi cell `formatter` vs `sorter` vs `headerFilter`, serta dukungan *frozen left column* (`Ticker` tetap terkunci saat user mobile melakukan swipe horizontal!). - `Tabulat...
- **Kelebihan Utama (Pros):** - **All-in-one vanilla JS grid (`0` runtime deps, MIT):** Sudah mencakup virtual scroll + multi-sort + filter header + frozen column `Ticker` + row click handler + formatting angka `tabular-nums` tanpa harus merangkai state manual dari nol seperti `@tanstack/table` (`#077`) + ...
- **Kekurangan / Risiko (Cons):** - **Ukuran bundle 13.6x lebih besar dibanding `@tanstack/virtual` (`#076`):** `tabulator.min.js` (`455,489 B`) + `tabulator.min.css` (`28,383 B`) = **`483,872 B` raw**, dibanding `tanstack-virtual.min.js` (`35,479 B` yang sudah ter-vendor di Kloter 4C). - **Perlu overrides CSS...
- **Alasan Keputusan Final:** `PILOT` (DIPERTAHANKAN - HEAD-TO-HEAD DI FASE 3R LAB VS `#076 TanStack/virtual`). Pemeriksaan pada `tabulator-tables@6.7.1` membuktikan zero runtime deps, MIT license, `frozen column` + `multi-sort` + `Virtual DOM` siap pakai dalam 1 library vanilla, dengan harga ukuran `483,872 B` raw (atau custom Rollup tree-shaken build) vs `tanstac... | Resolusi Fase 3R–6: Tabulator v6.x (MIT) bundled in public/vendor & registered in ACVendorLoader as structured table option alongside custom/TanStack tables
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tabulator v6.x (MIT) bundled in public/vendor & registered in ACVendorLoader as structured table option alongside custom/TanStack tables (`public/vendor/tabulator.min.js; public/vendor/tabulator.min.css; public/js/vendor-loader.js; NOTICE (#3)`)
- **Bukti Verifikasi / Catatan:** NOTICE #3; public/js/vendor-loader.js L47-52

#### #076 — TanStack/virtual
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/TanStack/virtual
- **URL Kanonik / Sumber Riset:** - `README.md` (4,780 B), `package.json`, `LICENSE` (`MIT`), `packages/virtual-core/package.json` (`3.19.13`, `dependencies: {}`), and `packages/virtual-core/...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `4f32cb3168dc3beaa30c91535466d6c0d3844e31` ; `@tanstack/virtual-core@3.19.13` ; verified exact match with `D:\auto-cuan-2\public\vendor\tanstack-virtual.min.js` (`35,479 B` raw / `~10.18 KB` gz)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `PILOT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** Engine virtualisasi UI *headless & framework-agnostic* (`@tanstack/virtual-core`) berkinerja 60 FPS yang hanya merender elemen DOM baris/kolom/grid yang tampak di layar plus buffer *overscan*, tanpa memaksakan markup HTML atau stylesheet apa pun ke aplikasi.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** *Zero-opinion headless virtualization*: aplikasi menjaga 100% HTML `<table>`/`<thead>`/`<tbody>`/`<tr>`, CSS Auto Cuan (`tokens-v7.css`), dan `aria-*` semantik sendiri, sementara instance `new Virtualizer(...)` cukup menghitung `getVirtualItems()` (index & offset piksel `start`/`end`) dan `getTotalSize()` agar `<tbody>` menyisipkan *sp...
- **Kelebihan Utama (Pros):** - **Super ringan (`35,479 B` raw / `~10.18 KB` gz):** 13.6x lebih kecil dibanding `#075 Tabulator` full (`483,872 B`), nol runtime dependency, lisensi MIT. - **Mempertahankan markup HTML `<table>` asli:** Tidak merusak selector test Playwright/Puppeteer eksisting, copy-paste t...
- **Kekurangan / Risiko (Cons):** - **Hanya menangani windowing scroll:** Tidak membawa sorting multi-kolom, column filter, CSV export, maupun frozen horizontal column out-of-the-box - jika fitur interaktif kolom dibutuhkan, developer harus membangun helper internal atau memasangkannya dengan headless engine l...
- **Alasan Keputusan Final:** `PILOT` (DIPERTAHANKAN - HEAD-TO-HEAD DI FASE 3R LAB VS `#075 Tabulator`). Meski `@tanstack/virtual-core@3.19.13` sudah di-vendor di Kloter 4C (`35,479 B`), owner belum puas dengan kualitas UX keseluruhan pasca-4D. Di Fase 3R Design Lab, `tanstack-virtual` harus diuji dan dipoles (CSS sticky column ticker kiri untuk `390x844`, sort hea... | Resolusi Fase 3R–6: TanStack Virtual v3.x (MIT) bundled & lazy-loaded for large BEI equity tables (Screener, Ranking, Struktur Pasar ~963 emiten)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** TanStack Virtual v3.x (MIT) bundled & lazy-loaded for large BEI equity tables (Screener, Ranking, Struktur Pasar ~963 emiten) (`public/vendor/tanstack-virtual.min.js; public/js/vendor-loader.js; NOTICE (#3)`)
- **Bukti Verifikasi / Catatan:** NOTICE #3; v7-4rc-modules.test.js; Chrome 60 FPS scroll check

#### #077 — TanStack/table
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/TanStack/table
- **URL Kanonik / Sumber Riset:** - `README.md` (6,783 B), `package.json` (`main`), `LICENSE` (`MIT`), and `packages/table-core/package.json` (`9.3.1`, `"dependencies": { "@tanstack/store": "...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `6d48b56fa6391526b9e38214e13b46e90d5e9501` ; `@tanstack/table-core@9.3.1` (depends on `@tanstack/store@^0.11.2`); compared against v8.21.2 UMD build (`57,750 B`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Engine state & model tabel *headless framework-agnostic* (`@tanstack/table-core`) untuk mengelola definisi kolom, multi-column sorting, filter global/per-kolom, grouping, agregasi, pinning kolom, visibilitas kolom, serta model baris tanpa memaksakan markup HTML/CSS apa pun ke aplikasi.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pemisahan total antara **Table State Machine** (`createTable`, `getSortedRowModel()`, `getFilteredRowModel()`, `getGroupedRowModel()`) dan UI markup/scroll rendering. TanStack Table v9 bahkan memperkenalkan reactivity berbasis `@tanstack/store` dan plugin worker eksperimental untuk dataset besar. - Untuk vanilla JS tanpa framework (`pu...
- **Kelebihan Utama (Pros):** - Arsitektur headless 100% agnostik dan berlisensi MIT; sangat kuat jika kelak Auto Cuan membutuhkan state tabel kompleks (column pinning + grouping multi-level + saved column presets + fuzzy ranking filter). - Menyediakan model kolom/filter deterministik yang mudah diunit-tes...
- **Kekurangan / Risiko (Cons):** - **DX vanilla JS lebih berat:** Dirancang dengan ergonomi framework reaktif (`@tanstack/react-table`, `svelte-table`, `vue-table`, v9 memakai `@tanstack/store`) sehingga menggunakannya di vanilla HTML/DOM murni jauh lebih verbose daripada helper array JS maupun `#075 Tabulato...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN). Pemeriksaan terhadap `@tanstack/table-core@9.3.1` mengonfirmasi ketergantungan `@tanstack/store` dan model reaktif ESM yang terlalu *over-engineered* untuk vanilla HTML/JS selama helper filter/sort Auto Cuan + `#076 @tanstack/virtual` (atau `#075 Tabulator`) sudah mencukupi. Pertahankan di cadangan opsional ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/077_tanstack_table.md)

#### #078 — grid-js/gridjs
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/grid-js/gridjs
- **URL Kanonik / Sumber Riset:** - `README.md` (3,598 B), `package.json` (`6.2.0`), `LICENSE` (`MIT`), and `src/grid.ts` (2,250 B - explicit `import { h, render, VNode } from 'preact'`). - V...
- **Versi / Commit Hash Diinspeksi:** Repository `master` @ `a8e41b91cb42a96dcd96da421ff578fa572ef07f` ; npm `gridjs@6.2.0` (`"dependencies": { "preact": "^10.11.3" }`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Plugin tabel JavaScript konvensional (`Grid`) yang membungkus Preact UI internal untuk membuat tabel HTML dasar lengkap dengan pagination, search input, dan column sorting lintas React, Vue, Angular, atau Vanilla JS.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pembungkusan DOM Preact di balik kelas wrapper JS imperatif (`new Grid({...}).render(container)`), mengisolasi template tabel di dalam Shadow/VNode internal Preact. - `src/grid.ts` memanggil `render(h(ConfigContext.Provider, ... h(Container, {})), container)` milik **Preact** internal. - Dirancang untuk pagination / client dataset sede...
- **Kelebihan Utama (Pros):** Cukup kecil untuk bundle all-in-one (`53.2 KB` UMD), berlisensi MIT, dan cepat dipasang untuk tabel administratif berhalaman sederhana.
- **Kekurangan / Risiko (Cons):** - **Membawa Preact runtime (`preact ^10.11.3`) secara internal:** Menyelipkan library VDOM kedua di balik wrapper grid untuk dataset finansial yang tidak memerlukan VDOM tambahan. - **Tidak ada virtualisasi scroll tinggi (`963` emiten) & minim kapabilitas grid finansial:** Tid...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan `src/grid.ts` dan `package.json` (`gridjs@6.2.0`) memverifikasi dependensi runtime `"preact": "^10.11.3"`, bundle `53,178 B` (lebih besar dari `tanstack-virtual.min.js` `35,479 B`), ketiadaan virtualisasi baris berkapasitas tinggi maupun frozen column, serta ekosistem yang menua (TS 4.9/Cypress 8)....
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/078_grid_js_gridjs.md)

#### #079 — ag-grid/ag-grid
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/ag-grid/ag-grid
- **URL Kanonik / Sumber Riset:** - `README.md` (47,243 B), `package.json`, `LICENSE.txt` (610 B - split MIT for `ag-grid-community` vs **Commercial** for `ag-grid-enterprise`), and `packages...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `e539336d05b1e520fab1abeb87942d1a7d183fcd` ; npm `ag-grid-community@36.3.0` (`ag-stack@36.3.0`, `ag-charts-types@14.3.0`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Data grid HTML/JS kelas enterprise dengan performa pembaruan sel streaming tinggi, row virtualization, floating header filter, pinned columns, serta fitur analitik lanjutan (row grouping, pivoting, server-side model, excel export, range copy) yang terbagi antara edisi **Community (MIT)** dan **Enterprise (Commercial)**.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Estetika tata letak grid finansial profesional (*Visual Benchmark Only*!): alignment angka kanan monospace/tabular (`tabular-nums`), sparkline/pill delta sel terukur, kontras baris *zebra subtle / hairline*, *header filter* kompak di bawah label kolom, dan pemisahan warna semantik hijau/merah terkendali di kanvas terang & gelap. - `ag-...
- **Kelebihan Utama (Pros):** - Kualitas ergonomi & estetika demo finansialnya (`ref_ag_grid_finance_light.png`, `ref_ag_grid_dark_perf.png`) menjadi referensi desain visual (*UX pattern*) tingkat tertinggi untuk Screener & Tabel Riset. - Virtualisasi cepat & lengkap jika aplikasi web memiliki anggaran bun...
- **Kekurangan / Risiko (Cons):** - **Bundle masif (`1,883,583 B` raw / `21.95 MB` unpacked):** Lebih dari **53x ukuran `tanstack-virtual.min.js`** (`35,479 B`) dan hampir **4x ukuran `#075 Tabulator`** (`483,872 B`), terlalu berat untuk aplikasi IDX berkebutuhan hanya ~963 baris per tabel! - **Lisensi Enterpr...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN DENGAN BUKTI LEBIH KUAT). Pemeriksaan `ag-grid-community@36.3.0` mengungkap ukuran minified bundle sebenarnya mencapai **`1,883,583 B` (~1.88 MB raw)** dengan 2 dependensi tambahan serta pemisahan fitur Enterprise komersial. Meski ditolak sebagai dependensi runtime, kedua screenshot hasil inspeksi visual (`ref_a...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/079_ag_grid_ag_grid.md)

#### #080 — fiduswriter/simple-datatables
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/fiduswriter/simple-datatables
- **URL Kanonik / Sumber Riset:** - `README.md` (4,143 B), `package.json` (`10.4.0`, `"license": "LGPL-3.0"`, `dependencies: { "dayjs": "^1.11.21", "diff-dom": "5.2.1" }`), `LICENSE` (`GNU LE...
- **Versi / Commit Hash Diinspeksi:** Repository `main` @ `0980b2b76b0e765202f6f2bacc1bc292d9c17ae5` ; npm `simple-datatables@10.4.0`
- **Lisensi:** LGPL-3.0
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Plugin tabel JavaScript/TypeScript vanilla penerus konsep `jQuery DataTables` tanpa jQuery yang memanajemen sorting, pencarian, dan *pagination* pada elemen `<table>` HTML lewat `diff-dom` dan parser tanggal `dayjs`.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Rekonsiliasi VDOM tabel (`diff-dom`) untuk memperbarui sel halaman aktif pada tabel `<table>` klasik sekaligus dukungan sortir tipe tanggal/teks tanpa jQuery. - `DataTable` (`src/datatable.ts`) membaca seluruh `<table>` awal ke array data memori (`readTableData`), membagi ke `pages[][]` (*client pagination*, bukan virtual scroll kontin...
- **Kelebihan Utama (Pros):** Cukup sederhana bagi situs admin CRUD atau CMS klasik yang menargetkan HTML `<table>` dengan pagination standar halaman 10–25 baris.
- **Kekurangan / Risiko (Cons):** - **Lisensi LGPL-3.0:** Terikat kewajiban copyleft lemah (LGPL) termasuk kewajiban menjaga kebebasan re-linking/modifikasi library & atribusi LGPL saat didistribusikan ke web browser - melanggar kebijakan bersih `Apache-2.0 / MIT / ISC only` Auto Cuan jika dipaketkan ke `publi...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan langsung pada `LICENSE` (**GNU LGPL-3.0**), `src/datatable.ts` (berbasis *pagination* + `diff-dom` alih-alih *virtual scroll* kontinu), dan ukuran `105,384 B` UMD (3x `#076 tanstack-virtual.min.js`) membuktikan tidak ada alasan untuk memakainya dibanding kandidat berlisensi MIT yang lebih cepat dan...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/080_fiduswriter_simple_datatables.md)

#### #081 — cytoscape/cytoscape.js
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/cytoscape/cytoscape.js
- **URL Kanonik / Sumber Riset:** - `README.md` (9,814 B), `package.json`, `LICENSE` (`MIT`, The Cytoscape Consortium), and `src/index.mjs` (1,133 B). - Verified `cytoscape@3.35.0` npm manife...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `b768734100fa49d24f5652361e4f2f3bdbcbce86` ; npm `cytoscape@3.35.0` ; exact match with `D:\auto-cuan-2\public\vendor\cytoscape.min.js` (`442,752 B` raw / `~135.80 KB` gz)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `PILOT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_BUNDLE`)
- **Ringkasan Fungsi & Hasil Riset:** Library teori graf dan visualisasi jaringan HTML5 Canvas *framework-agnostic* untuk memodelkan node, edge berarah/tak berarah, stylesheet berbasis selektor graf, algoritma graf (BFS/DFS/centrality), serta tata letak deterministik maupun force-directed pada relasi entitas.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pemisahan antara model graf & selector stylesheet deklaratif (`style: [{ selector: 'node[nodeType="emiten"]', ... }]`), rendering Canvas 2D multi-layer anti-DOM-bloat, kontrol kamera zoom/fit/pan terpusat, serta dukungan tata letak **deterministik `concentric` (`animate: false`)** yang mematuhi pedoman anti-motion-sickness Auto Cuan (`...
- **Kelebihan Utama (Pros):** - **0 dependencies & MIT license:** Berjalan murni sebagai UMD vanilla JS (`window.cytoscape`) dengan API seleksi & algoritma graf matang. - Mendukung tata letak **deterministik non-fisika (`concentric`, `breadthfirst`, `grid`)** dengan `animate: false`, ideal untuk memetakan ...
- **Kekurangan / Risiko (Cons):** - **Bobot bundle cukup besar (`442,752 B` raw / `~135.80 KB` gz):** Untuk graf kecil berjumlah `5–25 node` (misalnya pemegang saham utama BBCA di `Insider` atau 5 broker top di `Broker Hunter`), SVG terstruktur bawaan jauh lebih ringan (~`3–5 KB` kode) dan tajam di Retina disp...
- **Alasan Keputusan Final:** `PILOT` (DIPERTAHANKAN UNTUK AUDIT EFEKTIVITAS DI FASE 3R LAB). Walaupun Cytoscape.js v3.35.0 sudah dibundel secara lazy (`442,752 B`, MIT, `animate: false` `concentric` di 4C), keluhan UX & error pada halaman `Insider`/`Struktur Pasar` pasca-4D menuntut perbandingan objektif di Fase 3R Lab: apakah Cytoscape Canvas + label ellipsis + t... | Resolusi Fase 3R–6: Cytoscape.js (MIT) lazy-loaded via ACVendorLoader for Insider KSEI & Broker Hunter affiliation graphs paired with accessible parallel tables
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Cytoscape.js (MIT) lazy-loaded via ACVendorLoader for Insider KSEI & Broker Hunter affiliation graphs paired with accessible parallel tables (`public/vendor/cytoscape.min.js; public/js/vendor-loader.js; public/js/modules/intel-broker-insider.js; NOTICE (#11)`)
- **Bukti Verifikasi / Catatan:** NOTICE #11; test/v7-4rc-modules.test.js; test/v7-4rc-residual.test.js

#### #082 — jacomyal/sigma.js
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/jacomyal/sigma.js
- **URL Kanonik / Sumber Riset:** - `README.md` (4,871 B), `package.json` (monorepo root), `LICENSE.txt` (`MIT`, Copyright 2012-2026 Alexis Jacomy et al.), `packages/sigma/package.json` (`4.0...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `e7748c88c861f19cab00be80cb7f836c5fef61e8` ; npm `sigma@4.0.6` (`events@^3.3.0`, `graphology-utils@^2.5.2`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`VISUALLY_INSPECTED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Engine visualisasi jaringan graf berbasis **WebGL** di atas ekosistem `graphology` yang dikhususkan untuk merender ribuan hingga puluhan ribu node dan edge secara interaktif pada browser berakselerasi GPU.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Rendering graf berbasis GPU texture/program (`NodeProgram`/`EdgeProgram`) dengan dukungan label *SDF Atlas* dan *picking framebuffer*, memisahkan struktur data ke `graphology` terpisah. - `Sigma` (`sigma.ts`) wajib dipasangkan dengan instance `new Graph()` dari library `graphology` yang terpisah serta **menuntut koordinat `(x, y)` awal...
- **Kelebihan Utama (Pros):** Mampu memutar dan men-zoom `9.000+` node & edge pada 60 FPS bila aplikasi membutuhkan eksplorasi makronetwork masif. Lisensi MIT bersih.
- **Kekurangan / Risiko (Cons):** - **Misfit domain skala data & WebGL overhead:** Graf Insider KSEI dan Broker Hunter per saham IDX rata-rata berisi hanya **`5–40 node`**. Memakai WebGL + framebuffer picking + `graphology` terpisah hanya menambah kompleksitas GPU context loss (terutama Android & headless QA) ...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Baik inspeksi visual `ref_sigmajs_webgl_9k.png` maupun pembacaan source `packages/sigma/src/sigma.ts` (`393.9 KB` + wajib `graphology` + WebGL shaders tanpa layout otomatis) mengonfirmasi Sigma.js dibuat untuk jaringan skala ~10K node berbasis GPU, bukan diagram relasi KSEI/broker IDX berisikan 5–40 node yang ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/082_jacomyal_sigma_js.md)

#### #083 — visjs/vis-network
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/visjs/vis-network
- **URL Kanonik / Sumber Riset:** - `README.md` (5,798 B), `package.json`, `LICENSE-MIT`, `LICENSE-APACHE-2.0`, and `lib/index-legacy-bundle.ts`. - Verified `vis-network@10.1.5` npm manifest ...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `938bcde76a9a102d74db0806c83e7ef9095fedf5` ; npm `vis-network@10.1.5`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Library visualisasi jaringan interaktif klasik di Canvas HTML5 (keluarga `vis.js`) yang memfokuskan antarmuka drag-node berbasis simulasi fisika pegas (*force-directed physics solver* via `barnesHut`/`forceAtlas2Based`) dan manipulasi `vis.DataSet`.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Sistem `DataSet` dua-arah untuk penambahan node/edge dinamis serta penyetelan solver fisika Canvas. - `vis-network` secara bawaan menjalankan loop iterasi gaya pegas/tolak-menolak pada Canvas saat inisialisasi maupun ketika node digeser pengguna - model visual **graf membal & bergerak non-deterministik** yang secara eksplisit bertentan...
- **Kelebihan Utama (Pros):** Dual-licensed permisif `(Apache-2.0 OR MIT)` dan mudah membuat contoh sederhana graf fisika yang bisa di-drag pengguna awam.
- **Kekurangan / Risiko (Cons):** - **Simulasi fisika membal/non-deterministik secara default:** Setiap kali tab dibuka atau viewport berubah, node memantul mencari keseimbangan berbeda; menurunkan keterbacaan analitik KSEI dan melanggar aturan ketenangan motion Auto Cuan. - **Ukuran bundle & paket sangat gemu...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan pada `vis-network@10.1.5` membuktikan standalone UMD sebesar **`653,713 B`** (`84.58 MB` unpacked!), mengandalkan simulasi fisika force-directed yang memboroskan CPU mobile & melanggar ketenangan visual workstation, sementara `#081 Cytoscape.js` lebih ramping 32%, sudah ter-vendor di Kloter 4C deng...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/083_visjs_vis_network.md)

#### #084 — antvis/G6
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/antvis/G6
- **URL Kanonik / Sumber Riset:** - `README.md` (6,766 B), `package.json` (monorepo root), `LICENSE` (`MIT`, Alipay.inc), `packages/g6/package.json` (`5.1.1`, **11 runtime deps** termasuk `@a...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `d17fcd86534850e8af1e5e8d6eef9f443359915c` ; npm `@antv/g6@5.1.1`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Framework visualisasi graf analisis relasional komprehensif buatan AntV (`@antv/g6` v5) dengan tata letak node/edge bertingkat, combo grouping, plugin animasi/minimap, serta renderer `@antv/g` (Canvas/SVG/WebGL).
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Abstraksi combo/kluster graf berbasis graph-model terpisah (`@antv/graphlib`) dan konfigurasi behavior deklaratif (`drag-canvas`, `zoom-canvas`). - Mengombinasikan 11 paket `@antv/*` + `bubblesets-js` menjadi engine kanvas interaktif. - Untuk SPA vanilla tanpa bundler tree-shaking penuh, `dist/g6.min.js` berbobot **`1,383,347 B` (~1.38...
- **Kelebihan Utama (Pros):** Kaya plugin diagram alur korporasi/combo/node-clustering dan berlisensi MIT.
- **Kekurangan / Risiko (Cons):** - **Bundle UMD raksasa (`1,383,347 B` raw / `~1.38 MB`, `7.60 MB` unpacked / `2,063` file / 11 runtime deps):** Jauh melampaui anggaran ukuran aset graf untuk merely 2 tab (`Insider` & `Broker Hunter`) berkapasitas ~5–40 node. - Memuat referensi default ke `at.alicdn.com` di k...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN DENGAN DATA PASTI). Pengukuran langsung `@antv/g6@5.1.1` membuktikan `g6.min.js` berbobot **`1,383,347 B` (~1.38 MB raw)** - lebih dari **3.1x ukuran `cytoscape.min.js`** (`442,752 B`) - sambil menarik 11 dependensi runtime (`@antv/*` + `bubblesets-js`) dan mencantumkan referensi CDN eksternal `at.alicdn.com` di...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/084_antvis_g6.md)

#### #085 — visjs/vis-timeline
- **Kategori Katalog:** Tables and Networks
- **URL Utama:** https://github.com/visjs/vis-timeline
- **URL Kanonik / Sumber Riset:** - `README.md` (7,610 B) and `package.json` (`8.5.6` on npm, dual `(Apache-2.0 OR MIT)`, **9 peerDependencies** including `moment ^2.24.0`, `xss ^1.0.0`, `@eg...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `62fdbd867747e2fe4da671e24201ea2e832a8f1b` ; npm `vis-timeline@8.5.6`
- **Lisensi:** Apache-2.0 OR MIT (verified via package.json)
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Komponen visualisasi linimasa (*interactive timeline* & *Graph2d*) berbasis DOM/SVG untuk menampilkan peristiwa titik maupun rentang tanggal berkelompok (*grouped swimlanes*) yang bisa di-pan dan di-zoom dari rentang milidetik hingga tahun.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Zoomable horizontal event axis dengan pengelompokan swimlane untuk agenda korporasi (*dividend cum-date, RUPS, right issue, insider filing, HSC/catalyst alerts*). - Membungkus container DOM, mengambil array event `vis.DataSet([{ start, end, content, group }])`, merender item bar & milestone pada sumbu tanggal responsif berbasis `moment...
- **Kelebihan Utama (Pros):** Mendukung *pinch/drag* sumbu waktu secara native, pengelompokan baris multi-track (*swimlane*), dan dual-license permisif `(Apache-2.0 OR MIT)`.
- **Kekurangan / Risiko (Cons):** - **Tidak dibutuhkan di roadmap kloter V7 saat ini:** Auto Cuan tidak memiliki modul *Corporate Action Swimlane Timeline* penuh; daftar kronologis `Catatan Admin`, `Track Record`, `Insider`, dan `HSC updates` sudah jauh lebih mudah dibaca sebagai tabel/chronological feed yang ...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN SEBAGAI CADANGAN JANGKA PANJANG / TIDAK DIINSTAL DI V7). Verifikasi terhadap `vis-timeline@8.5.6` (`548,303 B` standalone UMD + `moment ^2.24.0` + 8 peer lainnya) membenarkan keputusan untuk **tidak memasangnya** di Fase 3R/4R saat ini karena kebutuhan event Auto Cuan masih lebih efektif disajikan lewat chrono...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/085_visjs_vis_timeline.md)

### Kelompok: QA and Security

#### #086 — microsoft/playwright
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/microsoft/playwright
- **URL Kanonik / Sumber Riset:** - `README.md` (11,262 B), `package.json`, `LICENSE` (`Apache-2.0`), and `packages/playwright-core/package.json`. - Verified `playwright@1.65.1` npm manifest ...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `80290e838ba588b841e49c0945dc5ac2f2dbc82f` ; npm `playwright@1.65.1` (`playwright-core@1.65.1`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_QA_TOOLING`)
- **Ringkasan Fungsi & Hasil Riset:** Framework otomatisasi dan pengujian E2E lintas mesin browser modern (**Chromium, Firefox, WebKit**) buatan Microsoft dengan *auto-waiting*, *web-first assertions*, tracing jaringan/DOM, emulasi mobile device (`390x844`), dan dukungan locator berbasis Accessibility/ARIA.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Determinisme *auto-waiting* + *actionability checks* sebelum klik, *role/aria locator* yang memverifikasi aksesibilitas serentak dengan fungsionalitas klik, serta *multi-engine WebKit verification* (sangat penting untuk menangkap perilaku viewport/sticky CSS iOS Safari pengguna IDX di Indonesia tanpa harus memiliki Mac). - `playwright`...
- **Kelebihan Utama (Pros):** - **Multi-browser nyata termasuk WebKit (Safari iOS):** Menangkap bug sticky header, `dvh` height modal auth (`loginModal`/`registerModal`), dan canvas scaling pada mobile iOS & desktop Safari yang luput oleh pengujian Chromium-only `puppeteer-core`. - **Auto-waiting & Accessi...
- **Kekurangan / Risiko (Cons):** - Binary browser Chromium/WebKit milik Playwright berukuran besar di mesin CI/lokal (~300–600 MB cache disk bila diunduh penuh - di VPS produksi Node 22 **harus nol instalasi** browser devDependencies via `npm ci --omit=dev`). - Tidak boleh mematahkan atau memaksa migrasi 80+ ...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN UNTUK FASE 3R LAB & FASE 5 QA HARNESS). Playwright (`1.65.1`, Apache-2.0) melengkapi `puppeteer-core` eksisting dengan pengujian *cross-browser* Chromium + WebKit (iOS mobile viewport `390x844`), *auto-waiting*, deteksi `console/pageerror` deterministik, dan integrasi `@axe-core/playwright`. Sesuai guardrail Fase... | Resolusi Fase 3R–6: Browser E2E multi-viewport screenshot, reflow, and Chart/Motion telemetry verification (alongside Puppeteer Core devDep)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Browser E2E multi-viewport screenshot, reflow, and Chart/Motion telemetry verification (alongside Puppeteer Core devDep) (`FASE_5 & FASE_6 verification scripts; V7_FINAL_DEPLOYMENT/verify-pg-staging & Chrome QA logs`)
- **Bukti Verifikasi / Catatan:** FASE_6_ULTIMATE_EXPERIENCE/logs/ & V7_FINAL_DEPLOYMENT/LANDING_CREATIVE_VERIFICATION.json

#### #087 — microsoft/playwright-mcp
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/microsoft/playwright-mcp
- **URL Kanonik / Sumber Riset:** - `README.md` (70,748 B header - catatan eksplisit dari Microsoft sendiri: ***"Modern coding agents increasingly favor CLI-based workflows over MCP because C...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `2337aff0213d28db41d3e3daf48cee19b3d0bd82` ; npm `@playwright/mcp@0.0.86`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Server **Model Context Protocol (MCP)** resmi dari tim Microsoft Playwright yang mengekspos kontrol browser Playwright ke AI coding agent melalui representasi terstruktur *accessibility snapshot* (tanpa harus membakar banyak token memotret setiap frame untuk klik dasar).
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Navigasi DOM deterministik melalui *Accessibility Tree Snapshot* (`aria-ref`), sekaligus pembatasan konteks agar agent bisa menginspeksi DOM & ARIA state terstruktur alih-alih menebak koordinat piksel gambar. - Menjalankan server stdio/HTTP MCP dengan `npx @playwright/mcp@latest`, membungkus `playwright-core` (pada `0.0.86` masih mengi...
- **Kelebihan Utama (Pros):** Berguna sebagai alat inspeksi ad-hoc agent bila IDE AI belum memiliki built-in browser controller, berlisensi Apache-2.0, dan memakai snapshot ARIA ringan.
- **Kekurangan / Risiko (Cons):** - **Mengonsumsi token konteks besar** saat skema 20+ MCP tool & accessibility tree halaman SPA padat (seperti `index.html` 18.700 baris Auto Cuan!) dikirim balik ke konteks model AI - bahkan `README.md` Microsoft sendiri menyarankan CLI/skrip untuk coding agent! - **Versi pra-...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN / TIDAK PERLU DIINSTAL). Verifikasi `package.json` (`0.0.86` terikat `playwright-1.66.0-alpha`) dan peringatan resmi pada `README.md` tentang efisiensi token mengonfirmasi bahwa untuk Auto Cuan, kombinasi **skrip Playwright `#086` + Puppeteer `#090` (CI deterministik tanpa token)** dan **built-in Antigravity b...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/087_microsoft_playwright_mcp.md)

#### #088 — vercel-labs/agent-browser
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/vercel-labs/agent-browser
- **URL Kanonik / Sumber Riset:** - `README.md` (8,856 B), `package.json` (`0.45.0`, `"engines": { "node": ">=22.0.0" }`, binary native multi-platform CLI di `optionalDependencies`, membawa `...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `a67ba089fec5fbfec07346aebad11666463d9799` ; npm `agent-browser@0.45.0`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** CLI otomasi browser berbasis **binary native Rust** buatan Vercel Labs (`agent-browser open`, `snapshot -i`, `click @e1`) yang dirancang agar AI coding agent mengendalikan Chrome for Testing dari shell tanpa meload skema MCP besar.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Antarmuka CLI ringkas (`snapshot -i` returning `@e1`, `@e2` interactive element refs) yang meminimalisasi payload DOM sebelum dikirim ke prompt AI coding agent. - Mengemas binary Rust pra-kompilasi lewat Node wrapper `bin/agent-browser.js` + Chrome for Testing untuk mempertahankan sesi daemon browser antar perintah shell. - Meski hemat...
- **Kelebihan Utama (Pros):** Lebih hemat token dibanding MCP server saat eksplorasi manual oleh agen AI shell, mendukung Node >=22, berlisensi Apache-2.0.
- **Kekurangan / Risiko (Cons):** - **Redundan total** dengan `#086 Playwright` (untuk tes skrip deterministik), `#090 puppeteer-core` (sudah terpasang di Auto Cuan dengan 96+ file skrip & test!), dan built-in Antigravity `browser` subagent (untuk inspeksi interaktif agen). - Mengunduh binary Rust CLI & instan...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN / TIDAK DIINSTAL). Verifikasi `agent-browser@0.45.0` mengonfirmasi perannya sebagai CLI kontrol agent berbasis Chrome+Rust yang sepenuhnya redundan terhadap `#090 puppeteer-core` (incumbent repo), `#086 playwright` (multi-browser test runner Fase 3R/5), dan Antigravity `browser` subagent.
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/088_vercel_labs_agent_browser.md)

#### #089 — browserbase/stagehand
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/browserbase/stagehand
- **URL Kanonik / Sumber Riset:** - `README.md` (18,217 B), `package.json`, and `LICENSE` (`MIT`, Copyright 2024 Browserbase Inc.). - Verified `@browserbasehq/stagehand@4.5.0` npm manifest (`...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `97ff3e1189d3205bee10127fdde992f3313ef228` ; npm `@browserbasehq/stagehand@4.5.0`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** SDK otomasi browser berbasis AI/LLM (`act`, `extract`, `observe`) dengan infrastruktur cloud `@browserbasehq/sdk` dan pemanggilan model AI berbayar (OpenAI/Anthropic/Gemini) untuk menjalankan skrip otomasi web non-deterministik secara semantik.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Abstraksi *natural-language browser execution* di atas CDP untuk skrip web scraping/workflow lintas situs pihak ketiga yang struktur DOM-nya sering berubah di luar kendali tim. - `Stagehand` mengaitkan langkah aksi browser ke panggilan API LLM (meminta model memilih selektor/elemen secara dinamis per langkah) dan diintegrasikan erat de...
- **Kelebihan Utama (Pros):** Berlisensi MIT dan kuat untuk proyek scraping situs eksternal tak terstruktur yang membutuhkan *LLM auto-healing*.
- **Kekurangan / Risiko (Cons):** - **Non-deterministik & ketergantungan API LLM / Browserbase Cloud:** Biaya API token LLM pada setiap eksekusi regression test + latensi tinggi + membutuhkan kunci rahasia provider AI di runner QA. - **Anti-pola untuk Acceptance/Regression Testing UI Internal:** QA UI Auto Cua...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan `@browserbasehq/stagehand@4.5.0` mengonfirmasi arsitektur AI/cloud SDK (`@browserbasehq/sdk`, `@opentelemetry/*`) yang berbiaya token LLM, lambat, dan melemahkan sifat *fail-fast* regression testing. `#086 Playwright` dan `#090 Puppeteer` jauh lebih cepat, gratis secara API, 100% lokal, dan determi...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/089_browserbase_stagehand.md)

#### #090 — puppeteer/puppeteer
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/puppeteer/puppeteer
- **URL Kanonik / Sumber Riset:** - `README.md` (3,013 B), `package.json`, `LICENSE` (`Apache-2.0`), and `packages/puppeteer-core/package.json` (`25.19.0`, `"engines": { "node": ">=22.12.0" }...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `0302b6be16039c6d779c96fe47235ae3ac77b60f` ; npm `puppeteer-core@25.19.0` ; compared against local `D:\auto-cuan-2\package.json` (`"puppeteer-core": "^25.12.0"`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_DEV_DEP`)
- **Ringkasan Fungsi & Hasil Riset:** Library otomatisasi browser Node.js resmi tim Chrome/DevTools untuk mengendalikan Chrome/Chromium atau Firefox melalui Chrome DevTools Protocol (CDP) & WebDriver BiDi; varian `puppeteer-core` berjalan ramping tanpa memaksa pengunduhan ulang browser apabila Chrome/Edge sistem sudah terpasang.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Kontrol langsung DevTools Protocol (`CDPSession` untuk metrik performa, heap/GC check, viewport sizing, media feature emulation `prefers-reduced-motion` / `prefers-color-scheme`), plus penggunaan `puppeteer-core` agar pipeline Windows & Linux CI bebas dari duplikasi unduhan biner browser raksasa saat `npm ci`. - Auto Cuan sudah mengins...
- **Kelebihan Utama (Pros):** - **Fondasi QA eksisting yang teruji mendalam:** 96+ file test dan tools Auto Cuan sudah bergantung pada `puppeteer-core`; mempertahankannya 100% mencegah regresi atau hilangnya cakupan suite regresi lama V6.5.5 -> V7. - Mendukung `puppeteer-core` headless menggunakan Chrome/E...
- **Kekurangan / Risiko (Cons):** - Tidak menguji **WebKit (iOS Safari engine)** seperti `#086 Playwright`, dan tidak memiliki mekanisme *auto-waiting / strict locator* built-in seketat Playwright sehingga skrip yang menulis `waitForTimeout`/sleep manual rentan *flaky* jika tidak ditulis memakai `waitForSelect...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN 100%). Audit repo `D:\auto-cuan-2` membuktikan `puppeteer-core@^25.12.0` sudah menopang 16 test file `test/*.test.js` dan 80 skrip `tools/*.js`. Mempertahankannya bersama `#086 Playwright` (untuk jangkauan WebKit + auto-waiting Fase 3R/5) menjaga 100% stabilitas harness yang ada, dan memperketat assertion pada sc... | Resolusi Fase 3R–6: Headless Chrome automation installed in package.json devDependencies (puppeteer-core ^25.12.0) for visual/rAF/DOM verification
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Headless Chrome automation installed in package.json devDependencies (puppeteer-core ^25.12.0) for visual/rAF/DOM verification (`package.json (devDependencies.puppeteer-core); verification scripts in FASE_6 & V7_FINAL_DEPLOYMENT`)
- **Bukti Verifikasi / Catatan:** verify_landing_creative.js; phase6_final_global_motion_check.js (31/31 PASS)

#### #091 — GoogleChrome/lighthouse
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/GoogleChrome/lighthouse
- **URL Kanonik / Sumber Riset:** - `package.json` (`13.6.0`, `"engines": { "node": ">=22.19" }`, internal bundling `axe-core: 4.14.0`, `puppeteer-core: ^25.16.0`, `csp_evaluator: 1.1.8`) and...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `ed5eb559f5bb2422df28ec5f80766909acc3a460` ; npm `lighthouse@13.6.0` (`engines.node: >=22.19`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_QA_TOOLING`)
- **Ringkasan Fungsi & Hasil Riset:** Audit terotomasi sumber-terbuka dari Google Chrome untuk mengukur skor **Performance (LCP, FCP, TBT/INP, CLS, Speed Index)**, **Accessibility**, **Best Practices**, dan **SEO** pada halaman web atau SPA terautentikasi melalui Chrome DevTools Protocol.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pengukuran metrik pengalaman pengguna berbasis lab deterministik (CPU throttling 4x & Slow 4G mobile preset untuk menguji kenyataan jaringan Android di Indonesia), diagnostik *render-blocking scripts*, *unused JavaScript*, `CLS` pergeseran layout, serta audit CSP & aksesibilitas dasar dalam satu laporan terukur (`0–100`). - Menjalankan...
- **Kelebihan Utama (Pros):** - Memberi bukti objektif terstandar atas skor Performance, Accessibility, & Best Practices pada Fase 3R Pilot & Gerbang Rilis Fase 5. - Mendukung **User Flow (`startFlow`)** sehingga halaman SPA di balik login (`#page-dashboard`, `#page-screener`, `#chart-workstation`) tetap d...
- **Kekurangan / Risiko (Cons):** - **Bobot instalasi dev besar (`19.35 MB` unpacked / 22 deps):** Tidak boleh masuk `dependencies` produksi atau server VPS 1 vCPU / 0 Swap! Jalankan secara global/CI (`npx`) atau dev machine khusus QA agar `package-lock.json` produksi tetap ramping. - Audit Chromium tunggal da...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN UNTUK QA PHASE 3R & 5). Verifikasi `lighthouse@13.6.0` (Apache-2.0, dukungan User Flow SPA terautentikasi & Node 22) meneguhkan Lighthouse sebagai alat audit terukur wajib di Fase 3R Lab dan Gerbang Fase 5 untuk memastikan skor Performance, Accessibility, dan Best Practices Desktop/Mobile tetap tinggi tanpa membe... | Resolusi Fase 3R–6: Landing & public route Performance/Accessibility/BestPractices/SEO/CLS audits
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Landing & public route Performance/Accessibility/BestPractices/SEO/CLS audits (`FASE_5_FINAL_QA_RELEASE_CANDIDATE/15_CP5D_LIGHTHOUSE_PERFORMANCE_AND_API_LATENCY.md`)
- **Bukti Verifikasi / Catatan:** Lighthouse / 97/100/100/100 CLS 0; /masuk 100/100/100/91

#### #092 — GoogleChrome/lighthouse-ci
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/GoogleChrome/lighthouse-ci
- **URL Kanonik / Sumber Riset:** - `README.md` (4,593 B), `package.json` (`engines.node: >=22.19.0`), and `LICENSE` (`Apache-2.0`). - Verified `@lhci/cli@0.16.1` npm manifest (`unpackedSize:...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `947c5790b8e2c29259c65a6cfebfb89432555bc8` ; npm `@lhci/cli@0.16.1`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Wrapper CLI dan server penyimpanan metrik CI resmi untuk `#091 Lighthouse` (`lhci autorun`, `lhci assert`) guna menjalankan audit PR berulang, memblokir PR saat skor atau ukuran budget turun di bawah ambang `lighthouserc`, serta membandingkan tren antar commit.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Konsep deklaratif `lighthouserc.json` (*performance budget assertions* per PR seperti max byte JS/CSS dan min CLS/Performance score) untuk mencegah regresi diam-diam setelah launch V7. - `lhci autorun` secara otomatis menyalakan/menunggu web server lokal, menjalankan 3x audit `#091 Lighthouse`, melakukan assertions (`lhci assert --pres...
- **Kelebihan Utama (Pros):** Mengotomasi rata-rata 3x run Lighthouse serta menjaga *resource size budgets* otomatis di GitHub Actions pada setiap PR jika diaktifkan kelak; lisensi Apache-2.0.
- **Kekurangan / Risiko (Cons):** - Menambah waktu eksekusi CI per PR (~2–4 menit untuk 3x Chromium runs + install dependensi `lighthouse`), berpotensi memperlambat feedback loop PR rutin ketika `tools/benchmark-static-assets.js` & Playwright sudah berjalan lebih cepat. - **Risiko privasi konfigurasi default:*...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN). `@lhci/cli@0.16.1` hanya pembungkus CI di atas `#091 Lighthouse` yang menarik 19+ MB dependensi dan fokus terutama pada rute statis publik kecuali dikustomisasi dengan auth script. Untuk fase recovery 3R–5, jalankan `#091 Lighthouse` secara langsung bersama Playwright + `tools/benchmark-static-assets.js`; ev...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/092_googlechrome_lighthouse_ci.md)

#### #093 — GoogleChrome/web-vitals
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/GoogleChrome/web-vitals
- **URL Kanonik / Sumber Riset:** - `README.md` (58,413 B header), `package.json` (`6.2.3`, `dependencies: {}`), `LICENSE` (`Apache-2.0`), and `src/index.ts` (873 B exporting `onCLS`, `onFCP`...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `94b3b4bced9d63b4ff6bfb8290bf1f505daa00bb` ; npm `web-vitals@6.2.3`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `OPTIONAL` (`SOURCE_REVIEWED`) -> **Status Final V7 = `OPTIONAL / UNUSED`** (`OPTIONAL`)
- **Ringkasan Fungsi & Hasil Riset:** Library JS mikroskopis resmi dari tim Google Chrome untuk mengukur metrik *Real User Monitoring (RUM)* Core Web Vitals (**LCP, INP, CLS, FCP, TTFB**) langsung di browser pengguna nyata secara sinkron dengan spesifikasi Chrome UX Report (CrUX).
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Observasi pasif via native browser `PerformanceObserver` (`buffered: true`, `event` timing untuk INP, `layout-shift` untuk CLS) dengan overhead hampir nol, serta pengukuran delta untuk SPA navigation (`onINP`/`onCLS`). - `src/index.ts` memanggil `PerformanceObserver` browser API lalu memanggil callback user dengan skor akhir ketika hal...
- **Kelebihan Utama (Pros):** Sangat ringan (`5,888 B` IIFE raw, ~`2–3 KB` brotli/gzip, 0 dependencies), standar emas Google CrUX, lisensi Apache-2.0.
- **Kekurangan / Risiko (Cons):** - Tanpa endpoint agregator internal di VPS/PostgreSQL maupun dashboard telemetry, memuat `web-vitals` di browser produksi hanya membuang 5.9 KB + listener `PerformanceObserver`. - Browser WebKit/Safari tidak mendukung penuh semua entri `PerformanceEventTiming` INP seperti Chro...
- **Alasan Keputusan Final:** `OPTIONAL` (DIPERTAHANKAN). Pemeriksaan `web-vitals@6.2.3` (`5,888 B` raw IIFE, `0` dependencies, Apache-2.0) memastikan ukurannya memang sangat kecil, tetapi tanpa agregator internal dan adanya keterbatasan beban request di VPS 1 vCPU serta kebutuhan prioritas fokus pada perbaikan performa inti terlebih dulu, memasukkannya ke produksi...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dibundel ke runtime produksi (disimpan sebagai referensi opsional).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/093_googlechrome_web_vitals.md)

#### #094 — dequelabs/axe-core
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/dequelabs/axe-core
- **URL Kanonik / Sumber Riset:** - `README.md` (11,044 B), `package.json` (`4.14.1`, `"license": "MPL-2.0"`, zero runtime dependencies), `LICENSE` (**Mozilla Public License, version 2.0**), ...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `32d9bd503128d4b52d818ca89140c1debe5d70d5` ; npm `axe-core@4.14.1` (`axe.min.js` = `653,780 B`)
- **Lisensi:** MPL-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_QA_TOOLING`)
- **Ringkasan Fungsi & Hasil Riset:** Mesin audit aksesibilitas standar industri (WCAG 2.0/2.1/2.2 Level A/AA/AAA, kontras warna terhitung langsung pada pixel CSS aktif, validasi atribut ARIA, struktur landmark/heading, serta pelabelan kontrol interaktif) dengan target **nol false-positive** pada halaman web modern.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Audit **computed DOM styles & ARIA states** secara otomatis di browser nyata (sehingga mampu mendeteksi rasio kontras teks Light/Night Research Mode yang gagal <4.5:1 - contoh kasus nyata temuan 4D seperti `.landing-hero-note` atau tombol muted - serta role/tablist/aria-label yang terlewat). - `axe.run()` disuntikkan ke dalam konteks h...
- **Kelebihan Utama (Pros):** - Menangkap otomatis ~57% masalah aksesibilitas WCAG secara faktual (termasuk **rasio kontras Light vs Night Dark** secara pixel-exact, tombol modal Close/eye-toggle tanpa `aria-label`, dan struktur `tablist`/`tab` pada switcher). - Zero dependencies, 100% agnostik (jalan di a...
- **Kekurangan / Risiko (Cons):** - Tidak dapat menguji *keyboard focus order intuitiveness*, navigasi crosshair chart Canvas (`<canvas>` dianggap hitam-putih buram kecuali diberi kontrol HTML & `aria-label` di sekitarnya), atau kejelasan bahasa Indonesia secara manual (43% sisanya tetap memerlukan uji tab key...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN - KHUSUS DEV/QA RUNNER). Verifikasi `axe-core@4.14.1` dan pemeriksaan `test/ui-redesign-a11y.test.js` membenarkan perlunya mesin WCAG deterministik untuk mengunci **0 critical/serious violations** lintas 19 tab + 3 modal auth pada Light Theme maupun Night Research Mode. Penting dicatat kepatuhan lisensi **MPL-2.0... | Resolusi Fase 3R–6: Automated WCAG 2.2 AA accessibility compliance audit (0 Critical/Serious across Light & Dark surfaces)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Automated WCAG 2.2 AA accessibility compliance audit (0 Critical/Serious across Light & Dark surfaces) (`FASE_5_FINAL_QA_RELEASE_CANDIDATE/14_CP5D_WCAG22_AA_AXE_CORE_AND_KEYBOARD_A11Y.md; public/vendor reference in lab`)
- **Bukti Verifikasi / Catatan:** 15/15 route audits 0 Critical/Serious violations

#### #095 — pa11y/pa11y
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/pa11y/pa11y
- **URL Kanonik / Sumber Riset:** - `README.md` (32,608 B), `package.json` (`10.0.0`, `"license": "LGPL-3.0-only"`, dependencies: `axe-core ~4.13.0`, `puppeteer ^25.9.0`, `@pa11y/html_codesni...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `5c3b4182f752cd145849f5b0fafd5cbbaa4f3da6` ; npm `pa11y@10.0.0` (`"license": "LGPL-3.0-only"`)
- **Lisensi:** LGPL-3.0
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Test runner aksesibilitas CLI/Node.js yang membungkus `Puppeteer`, `@pa11y/html_codesniffer`, dan `axe-core` untuk memindai kepatuhan WCAG pada daftar URL tunggal melalui perintah shell.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Konsep runner abstraksi ganda (`htmlcs` & `axe` runner) dengan kode exit threshold CLI (`error`, `warning`, `notice`). - Secara internal `pa11y@10.0.0` meluncurkan browser `puppeteer` penuh (`puppeteer ^25.9.0`, mengunduh biner Chrome tambahan!) lalu menyuntikkan `axe-core ~4.13.0` atau `HTML_CodeSniffer`. - Auto Cuan sudah mengadopsi ...
- **Kelebihan Utama (Pros):** Cepat dipasang via CLI sekali pakai bila proyek belum memiliki skrip Playwright/Puppeteer sama sekali.
- **Kekurangan / Risiko (Cons):** - **Lisensi LGPL-3.0-only:** Verifikasi `LICENSE` & `package.json` mengonfirmasi copyleft LGPL v3. - **Redundansi total & boros dependency:** Menarik `puppeteer` penuh + `axe-core ~4.13.0` + `mustache` + `bfj` hanya untuk melakukan pekerjaan yang jauh lebih fleksibel dijalanka...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Pemeriksaan langsung `package.json` & `LICENSE` `pa11y@10.0.0` membuktikan status **LGPL-3.0-only** dan fakta bahwa Pa11y sekadar membungkus `puppeteer ^25.9.0` + `axe-core ~4.13.0`, yang 100% redundan dengan arsitektur QA `#086 Playwright` + `#090 puppeteer-core` + `#094 axe-core` milik Auto Cuan.
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/095_pa11y_pa11y.md)

#### #096 — garris/BackstopJS
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/garris/BackstopJS
- **URL Kanonik / Sumber Riset:** - `README.md` (53,751 B - memuat pengumuman resmi author: ***"BackstopJS needs a new maintainer/owner. If you are passionate about VRT, reach out..."***), `p...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `a11d3657788bbffebd7a2b2eb5212006696afbff` ; npm `backstopjs@6.3.25`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Framework visual regression testing berbasis CLI & GUI perbandingan screenshot HTML report (`reference`, `test`, `diff` scrubber) yang mengatur capture browser + komparasi piksel via konfigurasi `backstop.json`.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Alur kerja VRT (`backstop reference` -> ubah CSS -> `backstop test` -> scrubber visual diff report -> `backstop approve`) dan dukungan multiple viewport desktop/mobile per skenario. - Meluncurkan instance Playwright/Puppeteer versi tersemat (`playwright ^1.40.1` atau `puppeteer ^22.1.0` versi lama!) berdasarkan skenario `backstop.json`...
- **Kelebihan Utama (Pros):** Memiliki laporan web UI scrubber *side-by-side* siap pakai bila sebuah tim belum punya harness skrip Puppeteer/Playwright sama sekali; lisensi MIT.
- **Kekurangan / Risiko (Cons):** - **Status pemeliharaan rapuh & pembengkakan dependensi (`20.1 MB` unpacked / 18 dependencies):** `README.md` secara eksplisit mengumumkan pencarian maintainer/owner baru; `package.json` memaksa `puppeteer ^22.1.0` + `playwright ^1.40.1` + `lodash` + `node-resemble-js` yang me...
- **Alasan Keputusan Final:** `REJECT` (PENURUNAN KEPUTUSAN BERBASIS BUKTI DARI `PILOT` KE `REJECT`). Verifikasi langsung pada `garris/BackstopJS` mengungkap tiga fakta penentu: (1) `README.md` menyatakan maintainer sedang mencari pemilik baru, (2) `backstopjs@6.3.25` menarik **`20.1 MB`** beserta `puppeteer@^22.1.0` dan `playwright@^1.40.1` lama yang menggandakan ...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/096_garris_backstopjs.md)

#### #097 — mapbox/pixelmatch
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/mapbox/pixelmatch
- **URL Kanonik / Sumber Riset:** - `README.md` (6,458 B), `package.json` (`8.0.0`, `"license": "ISC"`, `"dependencies": { "pngjs": "^7.0.0" }`), `LICENSE` (`ISC`, Mapbox 2025), and `index.js...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `40558aa7a835ce822771b564c88b644b455627df` ; npm `pixelmatch@8.0.0` (`dependencies: { "pngjs": "^7.0.0" }`) ; compared against `D:\auto-cuan-2\package.json` (`"pngjs": "^7.0.0"`)
- **Lisensi:** ISC
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_QA_TOOLING`)
- **Ringkasan Fungsi & Hasil Riset:** Library JS deterministik paling kecil dan cepat untuk membandingkan dua gambar PNG/RGBA pixel-per-pixel dengan **deteksi anti-aliasing** dan perhitungan jarak warna perseptual **OKLab HyAB**, menghasilkan jumlah piksel berbeda + image diff PNG untuk visual regression testing.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Deteksi anti-aliasing cerdas (agar perbedaan sub-pixel rendering font atau garis candlestick diagonal antarbrowsers tidak menghasilkan false-positive noise) serta metrik jarak warna perseptual OKLab + fitur `ignoreMask` (`Uint8Array` untuk menutupi region timestamp dinamis / harga live agar snapshot komparasi stabil!). - `index.js` mem...
- **Kelebihan Utama (Pros):** - **Pasangan alami 100% dengan `pngjs ^7.0.0` eksisting di Auto Cuan:** Zero dependency drift, `36.8 KB` total vs `20.1 MB` milik BackstopJS (`#096`)! - Deteksi anti-aliasing & OKLab color accuracy mengurangi false-positive dari variasi font ClearType/FreeType antara Windows &...
- **Kekurangan / Risiko (Cons):** - Merupakan *engine komparasi gambar tingkat rendah*, bukan runner full HTML dashboard - tim QA Auto Cuan perlu menulis helper ~40–60 baris untuk membaca PNG baseline vs actual dari `#086`/`#090` dan menyimpan PNG diff saat assertion gagal (hal sepele bagi Node.js `test/` suit...
- **Alasan Keputusan Final:** `ADOPT` (DITETAPKAN SEBAGAI PEMENANG VISUAL REGRESSION ENGINE ATAS `#096 BACKSTOPJS`). Verifikasi kode sumber `pixelmatch@8.0.0` (`index.js` + `ignoreMask` + OKLab) dan ukuran `36.8 KB` dengan dependensi tunggal `pngjs@^7.0.0` (exact version yang sudah ada di `D:\auto-cuan-2\package.json`) mengonfirmasi bahwa `pixelmatch` jauh lebih be... | Resolusi Fase 3R–6: Pixel-level visual regression comparison in visual verification pipelines
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Pixel-level visual regression comparison in visual verification pipelines (`Before/after screenshot comparison reports across Phase 3R/5D/6`)
- **Bukti Verifikasi / Catatan:** screenshots_phase5/ & screenshots/ before/after manifests

#### #098 — semgrep/semgrep
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/semgrep/semgrep
- **URL Kanonik / Sumber Riset:** - `README.md` (20,552 B) and `LICENSE` (26,526 B - **GNU Lesser General Public License v2.1 / LGPL-2.1**) from `semgrep/semgrep`. - Cross-checked Auto Cuan C...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `c4dbe9ee2fc6d0022ba02ef6b97c5954ed9549e3`
- **Lisensi:** LGPL-2.1
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_SECURITY_AUDIT`)
- **Ringkasan Fungsi & Hasil Riset:** Static Application Security Testing (SAST) CLI berkecepatan tinggi berbasis AST matching (`semgrep --config p/javascript` / `p/owasp-top-ten` dan aturan YAML custom) untuk mendeteksi kerentanan DOM XSS, injeksi SQL/command, bypass otorisasi, atau anti-pattern berbahaya di 30+ bahasa termasuk JavaScript/HTML/Node.js.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Aturan SAST deklaratif berbasis pola sintaks AST (bukan sekadar regex mentah!) sehingga mampu melacak sink `innerHTML = ...`, `insertAdjacentHTML`, `eval()`, serta *tainted express/http query input* di Node.js dan file JS frontend dengan cepat secara lokal maupun di CI. - Semgrep berjalan sebagai CLI / kontainer standalone eksternal sa...
- **Kelebihan Utama (Pros):** - Bisa dijalankan **100% lokal / CI cepat tanpa cloud SaaS** dan mendukung custom YAML rules spesifik untuk kontrak Auto Cuan (mis. larang `innerHTML` tanpa `esc()` atau larang token Telegram/Supabase bocor di client `public/`). - Melengkapi GitHub CodeQL dengan umpan balik de...
- **Kekurangan / Risiko (Cons):** - Lisensi binary engine inti adalah **LGPL-2.1** (harus dijalankan sebagai **CLI QA eksternal/offline gate**, TIDAK PERNAH dibundel atau di-link sebagai kode library aplikasi Auto Cuan). - Pada JavaScript murni IIFE yang besar (`public/index.html` ~18.700 baris dengan `<script...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN SEBAGAI EXTERNAL SECURITY GATE CLI DENGAN `--metrics=off`). Verifikasi `semgrep/semgrep` dan `.github/workflows/codeql-security.yml` mengonfirmasi perannya yang saling melengkapi: CodeQL menjaga CI GitHub, sedangkan Semgrep lokal (`--metrics=off`, custom YAML + `p/javascript` + `p/security-audit`) memberi peminda... | Resolusi Fase 3R–6: SAST pattern & ReDoS/XSS/SSRF static security auditing integrated into Phase 5 & pre-cutover checks
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** SAST pattern & ReDoS/XSS/SSRF static security auditing integrated into Phase 5 & pre-cutover checks (`tools/repo-security-audit.js; lib/ssrf-guard.js; lib/secret-redaction.js`)
- **Bukti Verifikasi / Catatan:** node tools/repo-security-audit.js (0 findings); test/v7-phase5c-security.test.js

#### #099 — gitleaks/gitleaks
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/gitleaks/gitleaks
- **URL Kanonik / Sumber Riset:** - `README.md` (27,690 B - memuat notice maintainer bahwa Gitleaks v8 berstatus *"feature complete / security patches only"*, sedangkan pengembangan fitur bar...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `5f6ec56cfa6f8c67648d863582c7ae2f206d5c1c`
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_SECURITY_AUDIT`)
- **Ringkasan Fungsi & Hasil Riset:** Pemindai rahasia (*secret scanner* berbasis CLI Go) berkecepatan tinggi yang memindai seluruh **riwayat commit git, file untracked/working tree, dan branch** untuk menemukan kebocoran API key, JWT, token bot Telegram, kunci privat RSA/OpenSSH, dan kredensial sensitif menggunakan puluhan aturan regex + deteksi entropi + `.gitleaksignore...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pencocokan pola multi-provider + penghitungan entropi Shannon di atas riwayat `git log` penuh (bukan hanya working tree HEAD!), sehingga rahasia yang sempat ter-commit lalu dihapus pada commit berikutnya tetap terdeteksi sebelum push/merge. - `tools/repo-security-audit.js` milik Auto Cuan (`security-gate.yml:40`) sudah sangat baik meme...
- **Kelebihan Utama (Pros):** - **Melengkapi celah `tools/repo-security-audit.js`:** Memindai `git log` history (menangkap secret yang pernah ter-commit pada branch PR `#955–#958` / Design Lab) plus 150+ pola vendor modern (Supabase, Postgres URI, Google AI/Gemini key, Telegram, AWS, SSH keys). - Binary tu...
- **Kekurangan / Risiko (Cons):** - Perlu `allowlist` terarah terhadap file bundle minified (`public/vendor/*.min.js`) atau fixture hash uji di `test/` agar entropi string base64 test tidak menimbulkan false positive. - Gitleaks v8 kini hanya menerima security patches (penulis mengarahkan fitur baru ke `better...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN). Pemeriksaan `config/gitleaks.toml` dan `tools/repo-security-audit.js` menunjukkan keduanya saling melengkapi: `tools/repo-security-audit.js` menguji 8 pola & tracked files secara instan lewat Node, sedangkan `gitleaks` mencakup ratusan aturan vendor + *commit history scanning* secara offline/MIT untuk memastika... | Resolusi Fase 3R–6: Zero-secret hygiene & dummy fixture token scrubbing across git history and evidence ZIP packagers
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Zero-secret hygiene & dummy fixture token scrubbing across git history and evidence ZIP packagers (`tools/repo-security-audit.js; D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/package-v7-evidence.js`)
- **Bukti Verifikasi / Catatan:** repo-security-audit.js PASS; ZIP packager SECRET_SCAN=CLEAN

#### #100 — aquasecurity/trivy
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/aquasecurity/trivy
- **URL Kanonik / Sumber Riset:** - `README.md` (5,588 B) and `LICENSE` (11,357 B - **Apache License 2.0**) from `aquasecurity/trivy`. - Cross-checked Auto Cuan dependency & deployment contex...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `f94c2ef22036ec1d3f2a85d34ce686b75a82ea41`
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `PILOT` -> Fase 2R = `ADOPT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_SECURITY_AUDIT`)
- **Ringkasan Fungsi & Hasil Riset:** Scanner kerentanan komprehensif open-source buatan Aqua Security untuk memindai **CVE dependensi OS/npm (`package-lock.json`)**, **kepatuhan lisensi (deteksi GPL/AGPL/LGPL di lockfile/SBOM!)**, **misconfiguration IaC/Nginx**, dan secret scan pada filesystem/git repo/kontainer.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Multi-scanner dalam satu CLI (`--scanners vuln,license,misconfig,secret`): bukan sekadar mencari CVE sebagaimana `npm audit`, tetapi secara serentak memproduksi **SBOM + audit lisensi paket** agar tidak ada transitive dependency berlisensi copyleft GPL/AGPL menyusup saat tim memasang paket baru di Fase 3R/4R! - `trivy fs --scanners vul...
- **Kelebihan Utama (Pros):** - **Audit Ganda CVE + Lisensi (`--scanners vuln,license`):** Langsung menegakkan aturan kepatuhan lisensi V7 (bebas GPL/AGPL) sekaligus menambal celah `npm audit`. - Berjalan di GitHub Actions (`trivy-action`) atau binary CLI lokal secara cepat di bawah lisensi **Apache-2.0**.
- **Kekurangan / Risiko (Cons):** - Binary vendor manual yang diunduh ke `public/vendor/*.min.js` **di luar `package-lock.json`** (misalnya `lightweight-charts.standalone.production.js`, `cytoscape.min.js`) tidak selalu terbaca versi CVE-nya oleh pemindai lockfile otomatis - untuk file statis `public/vendor/`,...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN). Pemeriksaan `aquasecurity/trivy` (`Apache-2.0`) dan `.github/workflows/security-gate.yml` membuktikan kebutuhan scanner yang melangkah lebih jauh dari `npm audit`: Trivy mendeteksi **CVE + kepatuhan lisensi copyleft (GPL/AGPL) + misconfig infrastruktur** sekaligus dalam satu eksekusi sebelum cutover Fase 5, mem... | Resolusi Fase 3R–6: Dependency vulnerability & lockfile hygiene verification (node_modules minimal deps: only @supabase/supabase-js runtime)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Dependency vulnerability & lockfile hygiene verification (node_modules minimal deps: only @supabase/supabase-js runtime) (`package.json; package-lock.json; tools/vps-deploy-preflight.js`)
- **Bukti Verifikasi / Catatan:** DEPS_COMPAT=IDENTICAL_LOCKFILE & clean dependency audit

#### #101 — OWASP/CheatSheetSeries
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/OWASP/CheatSheetSeries
- **URL Kanonik / Sumber Riset:** - `README.md` (4,111 B), `LICENSE.md` (`Creative Commons Attribution-ShareAlike 4.0 International` / `CC-BY-SA-4.0`), `cheatsheets/Cross_Site_Scripting_Preve...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `5254440ecf1a22dba9ddfab1608e4a70cdeb3964`
- **Lisensi:** CC-BY-SA-4.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADOPT` (`DOCUMENTATION_REVIEWED`) -> **Status Final V7 = `ADOPT`** (`ADOPT_SECURITY_STANDARD`)
- **Ringkasan Fungsi & Hasil Riset:** Standar praktik terbaik (*prescriptive engineering cheatsheets*) resmi dari OWASP bagi developer aplikasi web dan API dalam mencegah kerentanan krusial: XSS/DOM XSS, CSRF, Authentication/Session Management, HTTP Security Headers (CSP), Injection, Cryptographic Storage, dan Error Handling.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Pemisahan konteks sanitasi (*Output Encoding* terpisah untuk HTML Body, HTML Attribute, URL `http(s)://` validation blocking `javascript:`, CSS, dan JavaScript execution context), *DOM Sink Avoidance* (`textContent` / `createElement` sebelum `innerHTML`), CSRF & Same-Origin protection, serta strict Content Security Policy (CSP). - Proy...
- **Kelebihan Utama (Pros):** Panduan langsung siap pakai per mekanisme keamanan (*context-aware output encoding*, DOM sinks list, Session/CSRF/CSP recipes), bebas biaya, diakui industri global.
- **Kekurangan / Risiko (Cons):** Dokumen referensi konseptual semata: tidak menjalankan pengecekan otomatis (tetap wajib dikawal oleh `#098 Semgrep`, `#099 Gitleaks`, `.github/workflows/codeql-security.yml`, & `test/web-security-boundaries.test.js`). Lisensi dokumentasi `CC-BY-SA-4.0` berlaku pada teks markdo...
- **Alasan Keputusan Final:** `ADOPT` (DIPERTAHANKAN). Pembacaan `Cross_Site_Scripting_Prevention_Cheat_Sheet.md` & `DOM_based_XSS_Prevention_Cheat_Sheet.md` menegaskan bahwa SPA vanilla HTML/JS Auto Cuan tidak memiliki auto-escaping template ala React, sehingga aturan context-aware escaping (`textContent`/`esc()`), validasi URL, Session/CSRF boundary, dan CSP menj... | Resolusi Fase 3R–6: Session revocation, CSRF same-origin, SSRF DNS-pinning, AES-256-GCM BYOK encryption, scrypt + legacy SHA-256 auth hardening
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Session revocation, CSRF same-origin, SSRF DNS-pinning, AES-256-GCM BYOK encryption, scrypt + legacy SHA-256 auth hardening (`lib/admin-session.js; lib/ssrf-guard.js; lib/crypto-service.js; lib/auth-service.js; lib/admin-workspace-service.js`)
- **Bukti Verifikasi / Catatan:** test/v7-phase5c-security.test.js; test/v7-precutover-regression.test.js

#### #102 — OWASP/ASVS
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/OWASP/ASVS
- **URL Kanonik / Sumber Riset:** - `README.md` (11,165 B - documenting stable release **Version 5.0.0** alongside v4.0 baseline), `LICENSE.md` (`Creative Commons Attribution-ShareAlike 4.0 I...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `c21640eec4efd42aa20608c69f1ca2abd191fa1f` (includes **ASVS 5.0.0** stable & legacy `4.0`)
- **Lisensi:** CC-BY-SA-4.0
- **Status Evaluasi Arsip:** Fase 2 = `REFERENSI` -> Fase 2R = `ADAPT_PATTERN` (`DOCUMENTATION_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN_SECURITY`)
- **Ringkasan Fungsi & Hasil Riset:** Standar terbuka *Application Security Verification Standard* (ASVS v5.0 / v4.0) yang menyediakan daftar persyaratan kontrol terukur untuk verifikasi arsitektur, autentikasi, session management, access control, validasi input, API, dan proteksi file dalam aplikasi web.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Checklist terstruktur berbasis level risiko (Level 1 oportunistik dasar -> Level 2 aplikasi standar memproses data sensitif seperti **Auto Cuan**, yang mengatur akses akun VIP, autentikasi Telegram, admin privileges, & API data riil) untuk memastikan verifikasi keamanan dilakukan secara sistematis alih-alih ad-hoc. - Berfungsi sebagai ...
- **Kelebihan Utama (Pros):** Checklist spesifik terukur yang menutup area di luar cakupan tool SAST semata (seperti kebijakan desain kontrol akses admin vs pengguna biasa, reset password rate limit, validasi upload Excel/JSON bandarmologi di Admin Console).
- **Kekurangan / Risiko (Cons):** Dokumen spesifikasi komprehensif (>300 persyaratan) yang akan terasa birokratis jika diadopsi 100% secara kaku; harus **diseleksi (`ADAPT_PATTERN`)** ke kontrol ASVS Level 1 & Level 2 yang relevan langsung bagi aplikasi SPA Node.js 22 Auto Cuan.
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERTAHANKAN). Pemeriksaan terhadap `OWASP/ASVS` (termasuk ketersediaan ASVS 5.0.0) menegaskan nilainya sebagai standar daftar periksa *Access Control / Auth / Input Validation / Dependency Hygiene* terseleksi untuk Gerbang 1 Fase 5 Auto Cuan tanpa mengadopsi birokrasi enterprise berlebihan. | Resolusi Fase 3R–6: Fail-closed RBAC, immutable BUDI admin protection, magic-byte upload verification, linear secret redaction
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Fail-closed RBAC, immutable BUDI admin protection, magic-byte upload verification, linear secret redaction (`lib/admin-workspace-service.js (verifyActiveAdmin); lib/support-workspace-service.js; lib/secret-redaction.js`)
- **Bukti Verifikasi / Catatan:** test/v7-phase5a-residual.test.js; test/v7-precutover-regression.test.js (commit 206adf77)

#### #103 — GoogleChrome/workbox
- **Kategori Katalog:** QA and Security
- **URL Utama:** https://github.com/GoogleChrome/workbox
- **URL Kanonik / Sumber Riset:** - `README.md` (1,453 B - peralihan pemeliharaan ke tim Aurora), `package.json`, and `LICENSE` (`MIT`, Copyright 2018 Google LLC). - Verified `workbox-window@...
- **Versi / Commit Hash Diinspeksi:** Repository `HEAD` @ `4ea3138a120fd2c87389b54130e25f47e0fd7089` ; npm `workbox-window@7.4.1` (`workbox-core@7.4.1`)
- **Lisensi:** MIT
- **Status Evaluasi Arsip:** Fase 2 = `OPSIONAL` -> Fase 2R = `REJECT` (`SOURCE_REVIEWED`) -> **Status Final V7 = `REJECT`** (`REJECT`)
- **Ringkasan Fungsi & Hasil Riset:** Kumpulan library JavaScript resmi Google Chrome untuk mengelola **Service Worker** dan cache PWA offline (`StaleWhileRevalidate`, `CacheFirst`, `NetworkFirst`, precache manifests) di browser modern.
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** Mekanisme Service Worker intercept request (`fetch` event) untuk menyajikan respons offline/stale cache dari browser *Cache Storage* dan sinkronisasi versi pre-cache `workbox-window`. - `Workbox` mendaftarkan *Service Worker* persisten di origin aplikasi yang memotong seluruh permintaan JS/HTML/API melalui strategi caching (`CacheFirst...
- **Kelebihan Utama (Pros):** Berguna bagi aplikasi PWA murni yang memang menuntut akses penuh tanpa koneksi internet (offline notes/reader), berlisensi MIT.
- **Kekurangan / Risiko (Cons):** - **Risiko fatal stale financial market data & stuck SPA shell:** Kesalahan klasik Service Worker adalah meng-cache `index.html` atau snapshot data saham secara agresif sehingga trader melihat harga/rekomendasi kemarin, memicu *mismatch* versi API <-> UI pasca-deploy, dan sang...
- **Alasan Keputusan Final:** `REJECT` (DIPERTAHANKAN). Audit `GoogleChrome/workbox` (`workbox-window@7.4.1`) mengonfirmasi bahwa mengintersep rute SPA & API Auto Cuan melalui Service Worker menciptakan risiko tinggi harga pasar EOD basi, kegagalan sinkronisasi UI-API pasca-deploy, dan kebocoran/staleness data sesi antar tab - sedangkan kebutuhan cache performa ase...
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Tidak dipakai (REJECT mutlak pada Fase 2R/3R).
- **Bukti Verifikasi / Catatan:** Evidence ledger FASE_2R (research_items/103_googlechrome_workbox.md)

### Kelompok: Additional Mandatory Check — Trawangan

#### #104 — KaleksananBarqi/trawangan
- **Kategori Katalog:** Additional Mandatory Check — Trawangan
- **URL Utama:** https://github.com/KaleksananBarqi/trawangan
- **URL Kanonik / Sumber Riset:** https://github.com/KaleksananBarqi/trawangan (landing docs resmi: https://kaleksananbarqi.github.io/trawangan/)
- **Versi / Commit Hash Diinspeksi:** Remote GitHub `HEAD` @ `1f133766d5066689e5f9cd00dc745310262abc9a` ; package `v0.58.1` (`2026-11-25`)
- **Lisensi:** Apache-2.0
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN_WITH_NOTICE`)
- **Ringkasan Fungsi & Hasil Riset:** Repositori upstream sumber-terbuka aplikasi **trawangan** (*Native Multi-Asset & IDX Charting Terminal*, zero-paywall) yang memadukan desktop container Tauri v2 + Rust, UI Svelte 5 Runes, renderer WebGL2 120 FPS (`@luxalgo/vela`), kompilator Pine Script v6 (`pinets`), Neo-Quant Tonal Shell, Trade Plan / R-Multiple, multi-chart 1–4 grid...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - Prinsip keterbukaan & ketahanan zero-clutter: `Docked Structural Shell (ADR-0004)` menjaga kanvas harga 100% bebas kartu mengambang; panel Trading Plan / Order / Preview ditambatkan rapi (*docked*) agar candlestick BEI tidak pernah tertutup modal. - Kepatuhan lisensi berlapis di berkas `NOTICE`: memisahkan komponen berlisensi **Apach...
- **Kelebihan Utama (Pros):** - Repositori sumber-terbuka asli terverifikasi publik (200 OK), lengkap dengan changelog transparan (`v0.58.1`), daftar ADR arsitektur (`ADR-0004` s/d `ADR-0033`), audit aksesibilitas WCAG 2.1 AA tertulis (`ACCESSIBILITY.md`), dan ledger atribusi yang jujur tentang batas legal...
- **Kekurangan / Risiko (Cons):** - **Kewajiban Hukum Apache-2.0 Section 4(d) (`NOTICE` Part I):** Mengadaptasi atau mendistribusikan turunan pola/kode dari `trawangan` mewajibkan pencantuman tegas: (1) file `NOTICE`, (2) dokumentasi/README, dan (3) dialog `Tentang Aplikasi / About / Lisensi` yang menampilkan ...
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERTAHANKAN DENGAN ATURAN KEPATUHAN NOTICE KETAT). Pemeriksaan repositori publik `KaleksananBarqi/trawangan` (`v0.58.1`, commit `1f133766...`) mengonfirmasi bahwa repositori hidup, aktif diperbarui hingga 25 Nov 2026 (`ADR-0033` atribusi), berlisensi Apache-2.0 dengan `Mandatory Attribution Notice` jelas pada Part I ... | Resolusi Fase 3R–6: Institutional chart ergonomics (single-row header, left drawing rail, dock perimeter, OHLC magnet, command dispatcher isEditableElement) strictly without pinets AGPL-3.0 or Svelte
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Institutional chart ergonomics (single-row header, left drawing rail, dock perimeter, OHLC magnet, command dispatcher isEditableElement) strictly without pinets AGPL-3.0 or Svelte (`public/js/chart/workstation-controller.js; public/js/chart/drawing-engine.js; public/js/app.js; public/css/chart-workstation.css; NOTICE (#10)`)
- **Bukti Verifikasi / Catatan:** NOTICE #10; DESIGN_ARCHIVE_FASE5.md DS-3RB-11

#### #105 — D:\trawangan-main
- **Kategori Katalog:** Additional Mandatory Check — Trawangan
- **URL Utama:** D:\trawangan-main
- **URL Kanonik / Sumber Riset:** file:///D:/trawangan-main (local archive `v0.58.1`, sinkron dengan `https://github.com/KaleksananBarqi/trawangan`)
- **Versi / Commit Hash Diinspeksi:** Local archive `package.json` `"version": "0.58.1"`, `CHANGELOG.md [0.58.1] - 2026-11-25`, `package-lock.json` (`@luxalgo/vela` `0.8.3`, `pinets` `0.11.0`, `@luxalgo/vela-pinets` `0.2.15`)
- **Lisensi:** Apache-2.0 (plus NOTICE; pinets & @luxalgo/vela-pinets AGPL-3.0-only)
- **Status Evaluasi Arsip:** Fase 2 = `UTAMA` -> Fase 2R = `ADAPT_PATTERN` (`SOURCE_REVIEWED`) -> **Status Final V7 = `ADAPT PATTERN`** (`ADAPT_PATTERN_WITH_NOTICE`)
- **Ringkasan Fungsi & Hasil Riset:** Salinan lokal lengkap codebase & dokumentasi arsitektur proyek **trawangan** (`v0.58.1`), mencakup 33+ ADR desain (`DESIGN.md`, `ACCESSIBILITY.md`, `GLOSSARY.md`), `anti-slop/`, `themeEngine.ts` (37 preset tema + palet adaptif `--on-*`), `colorUtils.ts`, `Docked Structural Shell`, `TradePlanTab` / `TradePlanPreviewView`, `Gesture Draw`...
- **Pola UI / UX / Motion / Arsitektur yang Dipelajari:** - **`Docked Structural Shell` (`ADR-0004` & `ADR-0032`):** Membebaskan kanvas chart 100% dari *floating glass overlays* yang menghalangi candle - bahkan `FloatingThesisCard.svelte` sengaja dihapus pada `v0.57.0` dan dipindah menjadi tab `Preview` di panel docked kanan `TradePlanTab` (`Preview | Form | Teks | Riwayat`)! - **`Neo-Quant T...
- **Kelebihan Utama (Pros):** - Referensi lokal selengkap 177 file sumber + 79 dokumentasi ADR + 147 test unit (`D:\trawangan-main`) yang siap dipelajari *offline* secara instan untuk merancang `DESIGN.md` generasi baru Auto Cuan (Fase 2R-B). - Memperlihatkan **bukti nyata bagaimana antarmuka trading Indon...
- **Kekurangan / Risiko (Cons):** - **Perbedaan Konteks Produk Kritis (Tidak Boleh Ditiru Mentah):** 1. `trawangan` adalah **aplikasi desktop chart-first gelap default** (`#0F0F0F` + `#FF69B4`), sedangkan Auto Cuan adalah **Workstation Riset Saham IDX 19-tab berorientasi web Light-first (`#EFF1EC` + `#13785D` ...
- **Alasan Keputusan Final:** `ADAPT_PATTERN` (DIPERTAHANKAN & DIKONSOLIDASIKAN KE FASE 2R-B). Audit langsung terhadap `D:\trawangan-main` (`v0.58.1`, 177 src / 79 docs / 147 tests, `@luxalgo/vela ^0.8.3`) sekaligus rekonsiliasi dengan laporan `04` menegaskan bahwa kontribusi terbesar Trawangan bukan sekadar snippet `chart-drawing-tools.js` (yang sudah diport di 4B... | Resolusi Fase 3R–6: Local D:/trawangan-main deep forensic audit: exported ADR-0004/0010/0029/0032 & Anti-Slop patterns to Vanilla JS + IDX/BEI tick rules; strictly rejected pinets & @luxalgo/vela-pinets (AGPL-3.0)
- **Dipakai untuk Fitur Apa & Lokasi Berkas di Auto Cuan:** Local D:/trawangan-main deep forensic audit: exported ADR-0004/0010/0029/0032 & Anti-Slop patterns to Vanilla JS + IDX/BEI tick rules; strictly rejected pinets & @luxalgo/vela-pinets (AGPL-3.0) (`NOTICE (#10 & AGPL exclusion header); public/js/chart/*; test/v7-4rb-integration.test.js`)
- **Bukti Verifikasi / Catatan:** FASE_2R_RESEARCH_RECOVERY/04_TRAWANGAN_DEEP_DIVE_AND_FEATURE_MATRIX.md; NOTICE #10

---

## Bagian II — Referensi Tambahan Pasca-105 (`P106` – `P114`)

#### #P106 — jsPDF + jsPDF-AutoTable (Bundled PDF Export)
- **Kategori:** Post-105 Bundle & Fonts
- **URL Utama:** Tidak tercantum di katalog 105 (aset lokal public/vendor/)
- **URL Dokumentasi / Lokasi:** public/vendor/jspdf.umd.min.js; public/vendor/jspdf.plugin.autotable.min.js
- **Versi / Artefak:** Bundled UMD in public/vendor/ (warisan + V7 Notice #8)
- **Lisensi:** MIT License (NOTICE #8)
- **Keputusan Final V7:** `ADOPT`
- **Ringkasan Fungsi & Riset:** Generator PDF client-side untuk ekspor ringkasan DayTrade & laporan analitik tanpa ketergantungan backend rendering.
- **Pola yang Dipelajari:** Lazy script loading on-demand saat user menekan ekspor PDF agar initial landing/shell tetap ringan.
- **Kelebihan (Pros):** Zero server CPU cost di VPS 1-vCPU; berfungsi offline terhadap asset local vendor.
- **Kekurangan / Batasan (Cons):** Ukuran UMD ~404 KB total sehingga wajib lazy-load pasca klik.
- **Alasan Keputusan Final:** Sudah menjadi modul operasional aktif sejak pra-V7 dan diaudit kepatuhan lisensinya di NOTICE #8.
- **Dipakai di Auto Cuan & Berkas:** Ekspor PDF DayTrade/Market Report (public/daytrade-runtime.js, public/market-feature-runtime.js)
- **Bukti Verifikasi:** NOTICE #8; tools/apply-production-hotfixes.js (verifikasi lazy PDF loader)

#### #P107 — Fontsource Plus Jakarta Sans & Geist Mono + JetBrains Mono Fallbacks
- **Kategori:** Post-105 Typography & Self-Hosting
- **URL Utama:** Tidak tercantum di katalog 105 (aset Fontsource WOFF2 lokal)
- **URL Dokumentasi / Lokasi:** public/fonts/OFL-plus-jakarta-sans.txt; public/fonts/OFL-geist-mono.txt
- **Versi / Artefak:** Fontsource WOFF2 subsets (NOTICE #9)
- **Lisensi:** SIL Open Font License 1.1 (OFL-1.1)
- **Keputusan Final V7:** `ADOPT`
- **Ringkasan Fungsi & Riset:** Self-hosting penuh tipografi editorial *Plus Jakarta Sans* dan angka monospace *Geist Mono* lokal tanpa memanggil Google Fonts CDN.
- **Pola yang Dipelajari:** Eliminasi FOUT/FOIT eksternal CDN (`R-03`, `DS-P6-024`), dukungan mutlak `tabular-nums lining-nums` untuk tabel harga & P&L BEI.
- **Kelebihan (Pros):** Nol latensi/kebocoran privasi ke fonts.googleapis.com; lolos strict Anti-Slop CDN check.
- **Kekurangan / Batasan (Cons):** Harus menjaga file subset WOFF2 di `public/fonts/`.
- **Alasan Keputusan Final:** Syarat wajib kecepatan LCP Landing & aturan Anti-Slop 0 CDN eksternal.
- **Dipakai di Auto Cuan & Berkas:** Seluruh UI publik, Auth, Shell & Workstation (`public/css/tokens.css`, `public/landing.html`, `public/app.html`)
- **Bukti Verifikasi:** test/design-system-tokens-typography.test.js; test/v7-phase5d-ui-qa.test.js

#### #P108 — @electric-sql/pglite (Isolated WASM PostgreSQL Staging Engine)
- **Kategori:** Post-105 Database Staging Engine
- **URL Utama:** https://github.com/electric-sql/pglite
- **URL Dokumentasi / Lokasi:** https://www.npmjs.com/package/@electric-sql/pglite
- **Versi / Artefak:** @electric-sql/pglite@0.6.1 (tarball verified via npm registry, dev scratch only)
- **Lisensi:** Apache-2.0
- **Keputusan Final V7:** `ADOPT (STAGING TEST ONLY — EXCLUDED FROM PROD BUNDLE)`
- **Ringkasan Fungsi & Riset:** Mesin PostgreSQL 17 WASM yang berjalan murni di Node.js untuk mengeksekusi dan memverifikasi DDL, RLS, PL/pgSQL RPC, dan rollback skrip SQL Supabase sebelum menyentuh produksi.
- **Pola yang Dipelajari:** Pre-UP -> UP -> Idempotency 2x -> anon/authenticated RLS denial -> service_role grant -> Rollback -> Diff full `pg_get_functiondef/proacl/pg_constraint/pg_policies` -> Re-UP.
- **Kelebihan (Pros):** Menangkap bug nyata DDL Supabase (konflik `touch_money_management_updated_at()`, `app_users.role` vs `budi` UUID, rollback fungsi trial 10 hari) tanpa Docker atau mutasi DB produksi.
- **Kekurangan / Batasan (Cons):** Hanya dipakai pada direktori scratch terisolasi; tidak menguji HTTP PostgREST gateway Supabase secara langsung.
- **Alasan Keputusan Final:** Disetujui Owner secara eksplisit pada fase Pre-Cutover Staging Validation tanpa mengubah `package.json` produksi.
- **Dipakai di Auto Cuan & Berkas:** Staging verifikasi `V7_SUPABASE_MIGRATION_BUNDLE.sql` & `V7_SUPABASE_MIGRATION_ROLLBACK.sql` (`D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/verify-pg-staging.mjs`)
- **Bukti Verifikasi:** PG_STAGING_ALL_PASS (`postRollbackMatchedPreUpExactly: true` pada `pglite_staging_verified_final.log`)

#### #P109 — Awwwards Financial Editorial Storytelling & Signature Batik Living Observatory
- **Kategori:** Post-105 Creative Editorial & Motion Pattern
- **URL Utama:** https://www.awwwards.com/
- **URL Dokumentasi / Lokasi:** D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/LANDING_CREATIVE_RESEARCH_AND_REFERENCES.md
- **Versi / Artefak:** Creative Direction Synthesis Checkpoint A–B (commits c94737de & a3a8670c)
- **Lisensi:** Conceptual Visual Research (0 code copied)
- **Keputusan Final V7:** `ADAPT PATTERN`
- **Ringkasan Fungsi & Riset:** Pola editorial broadsheet kontras tinggi, masked headline reveal, sticky scrollytelling 5 bab, serta stage 3-lapis tanpa membungkus kartu grid seragam atau kaca blur berlebihan.
- **Pola yang Dipelajari:** Sticky 5-Chapter Product Observatory (`DS-P6-040`), Interactive 8-Pillar Batik Compass (`DS-P6-041`), Two-Tier 3-Layer Hero Stage (`DS-P6-039`), SMIL `<animateMotion>` pause-sync (`DS-P6-049`).
- **Kelebihan (Pros):** Memberikan ciri khas institusional Indonesia (*Limestone/Obsidian + Forest Jade + Burnished Gold*) yang lolos swap-logo test pada ~60 FPS (`p95 = 17.0ms`).
- **Kekurangan / Batasan (Cons):** Membutuhkan tuning breakpoint & button shield agar kurva SVG tidak memotong keterbacaan CTA di layar sempit.
- **Alasan Keputusan Final:** Menjawab langsung evaluasi Owner agar Landing Creative Edition tampil modern, interaktif, dan hemat CPU.
- **Dipakai di Auto Cuan & Berkas:** Landing Page (`public/landing.html`, `public/css/landing.css`, `public/js/landing.js`)
- **Bukti Verifikasi:** verify_landing_creative.js (637f video, 11/11 clicks, 508 rAF frames); chrome QA 320..1920px 0px overflow

#### #P110 — Supabase PostgreSQL Client (@supabase/supabase-js) & SQLite WAL (`market.sqlite`)
- **Kategori:** Post-105 Core Platform & Storage
- **URL Utama:** https://supabase.com/
- **URL Dokumentasi / Lokasi:** package.json (@supabase/supabase-js ^2.116.0); V7_SUPABASE_MIGRATION_BUNDLE.sql
- **Versi / Artefak:** @supabase/supabase-js@^2.116.0 (satu-satunya runtime dependency produksi)
- **Lisensi:** MIT (@supabase/supabase-js)
- **Keputusan Final V7:** `ADOPT`
- **Ringkasan Fungsi & Riset:** Arsitektur dual-store V7: SQLite `market.sqlite` khusus data pasar BEI berkecepatan tinggi di VPS (`PRAGMA quick_check = ok`), dan Supabase PostgreSQL khusus akun, RBAC, voucher, jurnal portofolio, preset screener, serta tiket dukungan.
- **Pola yang Dipelajari:** Pemisahan total data pasar publik vs PII/kredensial pengguna; failover fail-closed `503` saat DB admin tak tersedia (`206adf77`); atomic RPC kupon & trial.
- **Kelebihan (Pros):** Query pasar lokal sub-milidetik di VPS 1-vCPU tanpa biaya koneksi Postgres per tick, sementara auth & transaksi keuangan terlindungi RLS.
- **Kekurangan / Batasan (Cons):** Perlu sinkronisasi DDL manual lewat Supabase Dashboard SQL Editor ketika token Management API absen.
- **Alasan Keputusan Final:** Fondasi resmi Auto Cuan V6 -> V7 yang diperkeras 10 tabel/RPC baru dan fail-closed auth di V7.
- **Dipakai di Auto Cuan & Berkas:** Auth, Admin, Voucher, Support, AI BYOK, Journal, Screener Presets (`lib/*`, `api/*`, `V7_SUPABASE_MIGRATION_BUNDLE.sql`)
- **Bukti Verifikasi:** test/v7-precutover-regression.test.js; PGlite PG_STAGING_ALL_PASS; 79-table pre-cutover backup verified

#### #P111 — Google Gemini API, OpenAI API, Anthropic Claude API & OpenAI-Compatible Custom Gateway
- **Kategori:** Post-105 AI Multi-Provider Gateways
- **URL Utama:** https://ai.google.dev/ ; https://platform.openai.com/ ; https://docs.anthropic.com/
- **URL Dokumentasi / Lokasi:** FASE_5_FINAL_QA_RELEASE_CANDIDATE/18_EXTERNAL_INTEGRATIONS_HONESTY_MATRIX.md; lib/ai-provider.js
- **Versi / Artefak:** HTTP REST adapters audited vs Gemini /v1beta/models (HTTP 200, 50 models)
- **Lisensi:** Commercial APIs (Customer BYOK & Admin-configured)
- **Keputusan Final V7:** `ADOPT (MOCK-TESTED + LIVE DISCOVERY; QUOTA-PROTECTED)`
- **Ringkasan Fungsi & Riset:** Router multi-provider untuk Analisis AI Saham (BYOK pengguna terenkripsi AES-256-GCM) dan Asisten Si Mata Customer Support (Admin Console Tab AI Provider Manager terpisah).
- **Pola yang Dipelajari:** Write-only masked key storage, HTTPS-only + SSRF DNS pinning (`lib/ssrf-guard.js`), penolakan prompt injection, serta fallback `LOCAL_KB_ONLY` bila AI nonaktif.
- **Kelebihan (Pros):** Fleksibilitas penuh tanpa vendor lock-in; isolasi ketat kunci pribadi anggota vs kunci support admin.
- **Kekurangan / Batasan (Cons):** Eksekusi live `generateContent` tetap membutuhkan `ENCRYPTION_SECRET` >= 32B terpasang di `.env` VPS dan kuota API.
- **Alasan Keputusan Final:** Dirancang di 3R-A/3R-C/4R-B/4R-CDE; live discovery `:countTokens` & `/v1beta/models` terbukti HTTP 200 dengan 0 konsumsi kuota generasi.
- **Dipakai di Auto Cuan & Berkas:** Analisis AI Saham & Si Mata Support (`lib/ai-provider.js`, `lib/support-workspace-service.js`, `lib/crypto-service.js`)
- **Bukti Verifikasi:** test/v7-4rb-integration.test.js; test/v7-4re-cp6-9-support-ai-telegram.test.js; Gemini /v1beta/models HTTP 200

#### #P112 — Telegram Bot API (@bismilah_auto_cuan_bot & @AutoCuanVerificationBot)
- **Kategori:** Post-105 Messaging & Verification
- **URL Utama:** https://core.telegram.org/bots/api
- **URL Dokumentasi / Lokasi:** lib/telegram-verification.js; lib/telegram-verify-bot.js; lib/support-workspace-service.js
- **Versi / Artefak:** Long-polling bots + Support Webhook (`TELEGRAM_WEBHOOK_SECRET`)
- **Lisensi:** Telegram Bot Platform Terms
- **Keputusan Final V7:** `ADOPT`
- **Ringkasan Fungsi & Riset:** Integrasi dua jalur resmi Telegram: verifikasi registrasi Base32 `XXXX-XXXX` (TTL 15m) + OTP reset sandi, serta eskalasi tiket support & balasan dua arah Admin -> User.
- **Pola yang Dipelajari:** Fail-closed webhook verification, anti-replay `update_id`, pelarangan perintah shell via pesan, `ADMIN_TELEGRAM_ID` allowlist, dan resolving `userTelegramChatId` via `telegram_subscription_links` + `app_user_telegram_verifications`.
- **Kelebihan (Pros):** Teruji mengirim DM terotorisasi (`messageId: 377`) langsung ke Admin tanpa siaran massal publik.
- **Kekurangan / Batasan (Cons):** Memerlukan `TELEGRAM_WEBHOOK_SECRET` aktif untuk rute webhook dua arah di produksi.
- **Alasan Keputusan Final:** Kontrak autentikasi & dukungan pelanggan inti Auto Cuan sejak V6 yang diperluas aman pada V7.
- **Dipakai di Auto Cuan & Berkas:** Verifikasi akun, Reset OTP, Inbox Support Admin (`lib/telegram-*.js`, `lib/support-workspace-service.js`, `lib/auth-recovery.js`)
- **Bukti Verifikasi:** test/v7-4re-cp6-9-support-ai-telegram.test.js; test/v7-precutover-regression.test.js; live DM admin verified

#### #P113 — Yahoo Finance Chart v8 (`api/candles.js`), Stock Arjum Broker Flow & KSEI Balancepos / IDX Calendar
- **Kategori:** Post-105 Market Data Providers & Legal Gate
- **URL Utama:** https://legal.yahoo.com/sg/id/yahoo/terms/otos/index.html ; https://www.idx.co.id/
- **URL Dokumentasi / Lokasi:** DESIGN_ARCHIVE_FASE5.md (DS-SEC-005); V7_FINAL_DEPLOYMENT/DATABASE_MIGRATION_VALIDATION.md
- **Versi / Artefak:** Production feed adapters monitored via cron & SQLite
- **Lisensi:** Yahoo Non-Commercial OTOS / Internal Private Usage Constraints (**DS-SEC-005**); BEI Official Trading Calendar
- **Keputusan Final V7:** `ADOPT (EOD/KSEI) + BLOCKED/GATED (PUBLIC COMMERCIAL REDISTRIBUTION `DS-SEC-005`)`
- **Ringkasan Fungsi & Riset:** Sumber data historis pasar modal: Yahoo Chart v8 untuk OHLCV intraday/daily, Stock Arjum untuk broksum ALL/Foreign/Insider (kuota terlindungi `0` call berbayar saat QA), dan data resmi KSEI Pemegang Saham.
- **Pola yang Dipelajari:** Strict `D = ALL - Foreign` parity, pemisahan kalender Sen-Kam vs Jumat, deteksi `PROVIDER_UNAVAILABLE` jujur (`ABBA`), proteksi 0 redistribusi `arjum_broker_summary_*` pada `/api/landing-snapshot`, serta penahanan rilis feed intraday non-komersial tanpa izin.
- **Kelebihan (Pros):** Menjamin integritas data 961+ emiten BEI dan kejujuran status EOD vs intraday.
- **Kekurangan / Batasan (Cons):** Redistribusi komersial data Yahoo/broker mentah dibatasi ketentuan ToS (`DS-SEC-005`).
- **Alasan Keputusan Final:** Owner mengunci kepatuhan ToS (`ACC CUTOVER`): public endpoint membersihkan payload mentah & status data tetap transparan.
- **Dipakai di Auto Cuan & Berkas:** SQLite pipeline, Chart MTF, Bandarmologi, Insider KSEI (`lib/chart-engine/intraday-fetcher.js`, `api/candles.js`, `api/landing-snapshot.js`)
- **Bukti Verifikasi:** test/v7-4rb-integration.test.js; DATABASE_MIGRATION_VALIDATION.md (315,032 market_rows audit)

#### #P114 — Oracle Always Free 1-vCPU VPS (PM2 + Nginx) & Cloudflare Tunnel (`autocuan-web-tunnel`) + Vercel Compat Layout
- **Kategori:** Post-105 Deployment & Edge Infrastructure
- **URL Utama:** https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/
- **URL Dokumentasi / Lokasi:** vercel.json; ecosystem.config.js; D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/DEPLOYMENT_PLAN_V7.md
- **Versi / Artefak:** Production Runtime Environment (5 PM2 processes, Node.js 22 CommonJS)
- **Lisensi:** Infrastructure / Apache-2.0 (cloudflared/PM2)
- **Keputusan Final V7:** `ADOPT`
- **Ringkasan Fungsi & Riset:** Konfigurasi deploy hibrida aman: Node 22 + Express/CJS API gateway terkompresi (`<= 13` top-level `api/` Vercel functions), zero build step wajib, symlink atomic switch + backup pre-cutover 807 MB + personal store eksternal `/home/ubuntu/auto-cuan-shared/personal-store`.
- **Pola yang Dipelajari:** Atomic symlink swap, immutable permission `.sh` `100755`, cron lock & single-flight queue untuk VPS 1-vCPU.
- **Kelebihan (Pros):** Zero bundler build failure risk; instant rollback dengan symlink switch.
- **Kekurangan / Batasan (Cons):** Sensitif terhadap memory leak & blocking synchronous scan di 1 vCPU sehingga memaksa lazy vendor loading & TTL cache.
- **Alasan Keputusan Final:** undefined
- **Dipakai di Auto Cuan & Berkas:** Routing, Deployment, Staging & Backup (`vercel.json`, `server.js`, `tools/local-dev-server.js`, `tools/vps-deploy-preflight.js`)
- **Bukti Verifikasi:** tools/vps-deploy-preflight.js PASS; Staging release v7_206adf77 ready=true
