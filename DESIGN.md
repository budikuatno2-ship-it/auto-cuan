# DESIGN.md - Spesifikasi Desain & Arsitektur Kanonik Auto Cuan V7 (`Final Consolidated Edition`)

> **Status Dokumen:** Canonical Single Source of Truth (`D:\auto-cuan-4ra\DESIGN.md`), disinkronkan 1:1 dengan arsip perencanaan V7 (`D:\AUTO_CUAN_V7_PLANNING\V7_FINAL_DEPLOYMENT\DESIGN.md`).
> **Warisan & Konsolidasi Keputusan:** Mengonsolidasikan dan memelihara utuh **`318`** keputusan kanonik Fase 1–5 (`DS-BRAND-001`..`DS-3RE-024`, [DESIGN_ARCHIVE_FASE5.md](file:///D:/AUTO_CUAN_V7_PLANNING/FASE_6_ULTIMATE_EXPERIENCE/DESIGN_ARCHIVE_FASE5.md)), **`51`** keputusan Fase 6 & Landing Creative Edition (`DS-P6-001`..`DS-P6-051`, basis lock `369`), serta **`6`** keputusan pengerasan pra-cutover (`DS-PC-001`..`DS-PC-006`) = **`375` total keputusan terlacak**.
> **Identitas Publik Mutlak:** **`Auto Cuan`** (`0` tanda hubung `Auto-Cuan`, `0` string `"V7"`/`"Fitur V7"` di antarmuka publik/anggota, `0` tautan repositori pribadi GitHub pada situs publik, `0` karakter em-dash UI, `0` `#000000` murni, `0` CDN eksternal).
> **Lampiran Resmi Terkait:** [Katalog 105+ Referensi](docs/design/V7_REFERENCE_CATALOG.md) · [Matriks Keputusan & Lisensi Referensi](docs/design/V7_REFERENCE_DECISION_MATRIX.md) · [Sejarah Keputusan Lengkap (`375` ID)](docs/design/V7_DESIGN_DECISION_HISTORY.md) · [Spesifikasi Halaman, RBAC & Fitur](docs/design/V7_FEATURE_SPECIFICATION.md) · [Spesifikasi Motion & Performa](docs/design/V7_MOTION_SPECIFICATION.md) · [Matriks Keterlacakan Kode & Uji](docs/design/V7_IMPLEMENTATION_TRACEABILITY.md) · [Lisensi Pihak Ketiga (`NOTICE`)](NOTICE).

---

## 1. Identitas Produk, Positioning & Prinsip Arsitektur

Auto Cuan adalah platform intelijen ekuitas dan stasiun kerja pasar modal Indonesia (**BEI / IDX**) berderajat institusional dalam gaya editorial **Signature Batik Tulis Living Broadsheet & Interactive BEI Cockpit** (*Limestone Archival Desk* pada mode terang default, *Obsidian Batu Bara* pada mode gelap).

### Tiga Prinsip Fondasi (`V7`)
1. **Satu Bahasa Desain, Kalibrasi Per Permukaan:** Landing (`/`) tampil sinematik dan eksploratif (`ENERGY 3 / RHYTHM 3 / MOTION 3`); Halaman Publik & Autentikasi tenang serta jelas (`ENERGY 2 / RHYTHM 2 / MOTION 2`); Workspace 21 Rute responsif tanpa jitter tabel (`ENERGY 2 / RHYTHM 1 / MOTION 2`); Kanvas Harga Chart Workstation murni tanpa animasi pengganggu (`ENERGY 2 / RHYTHM 1 / MOTION 1`, `animation: none` pada `<canvas>`).
2. **Kejujuran Numerik & Fail-Closed Mutlak:** Setiap angka di layar wajib bersumber dari data SQLite/KSEI/Supabase aktual atau formula server yang deterministik. Data kosong bernilai `null` dan dirender jujur (`--` atau `"Data tidak tersedia"`), dilarang menyulap kekosongan menjadi `0` atau memalsukan ticker/win-rate/testimoni.
3. **Arsitektur Node 22 Vanilla & Nol Utang Copilot/Copyleft:** Dipertahankan sebagai HTML/CSS/JS Vanilla SPA + Node 22 CommonJS berdependensi minimal (`@supabase/supabase-js` satu-satunya runtime dep) dengan **penolakan mutlak** terhadap `AGPL-3.0` (`pinets`, `@luxalgo/vela-pinets`), `GPL-3.0` (`TradeX-chart`), `LGPL-3.0` (`pa11y`, `simple-datatables`), serta pembatasan legal redistribusi data non-komersial (`DS-SEC-005`).

---

## 2. Batas Brand, Domain BEI & Kebijakan Pasar Modal

- **Nama Resmi:** Eksklusif `Auto Cuan` (`DS-BRAND-001`). Spesifikasi pra-V7 (`v1.1`) disimpan hanya sebagai arsip baca di [docs/archive/DESIGN_PRE_V7_v1.1.md](docs/archive/DESIGN_PRE_V7_v1.1.md) dan dilarang dipakai untuk mengembalikan tampilan lama.
- **Standar Bahasa & Numerik Indonesia (`DS-SEC-004`):** Zona waktu kanonik **`WIB (Asia/Jakarta)`**; format `id-ID` (`tabular-nums lining-nums`, ribuan titik, desimal koma); satuan baku mutlak `jt` / `M` / `T`, `1 lot = 100 lembar` (nol `"Mrd"`, nol bug pembagian ganda `/1000`); kalender bursa resmi BEI Senin-Kamis (`12:00-13:30`) vs Jumat (`11:30-14:00`) serta papan **FCA / Akselerasi** (tick size `Rp 1`, batas AR `10%` `>Rp10`).
- **Netralitas Indeks & Kepatuhan Edukasi:** **IHSG (`^JKSE`)** dilarang keras memunculkan sinyal `BUY/SELL/Entry/SL/TP` (`DS-BRAND-005`). Seluruh rencana perdagangan bersifat alat bantu analisis riset berbasis probabilitas/R:R, bukan ajakan membeli atau jaminan keuntungan (`ketentuan.html` 12 Pasal & 8 Batasan Risiko v1 tetap utuh).
- **Kebijakan *Si Mata* (`DS-MOT-006`, Owner ACC `Opsi R-C`):** Tidak pernah muncul otomatis di Hero Landing atau mengganggu workspace harian; berfungsi ketat sebagai asisten edukasi & bantuan on-demand di Pusat Bantuan dengan label *"Asisten Edukasi AI (Bukan Admin Manusia)"*.

---

## 3. Sistem Desain: Palet Warna, Tipografi, Spasi & Isolasi CSS

Seluruh token dirancang menggunakan struktur 3 lapis *Style Dictionary* (`D:\auto-cuan-v7-lab\v7-lab\tokens\tokens.json` & `sd.config.mjs`) dan dikompilasi ke [`public/css/tokens.css`](public/css/tokens.css) serta [`public/css/public-pages.css`](public/css/public-pages.css), dimuat seragam sebelum paint melalui `/js/theme-boot.js` (`localStorage.ac_theme` dengan migrasi otomatis `autocuan_theme`).

### 3.1 Token Warna Kanonik Terverifikasi WCAG 2.1 AA/AAA (`public/css/tokens.css`)
| Token | Mode Terang (*Limestone*) | Mode Gelap (*Obsidian*) | Peran Visual |
|---|---|---|---|
| `--ac-bg` | `#F4F3EE` | `#101413` | Kanvas utama hangat bebas silau (`0` `#000000`) |
| `--ac-surface` | `#FFFFFF` | `#171D1B` | Panel kartu, tabel, dialog, area chart |
| `--ac-surface-sunken` | `#ECECE5` | `#0B0E0D` | Rail kiri, topbar, header kolom, footer |
| `--ac-surface-hover` | `#E6E6DE` | `#252F2B` | State hover item daftar, tabel, navigasi |
| `--ac-ink` / `-2` / `-dim` | `#171D1B` / `#43504B` / `#58655F` | `#E9EEEB` / `#B9C5C0` / `#95A59E` | Hierarki baca kontras `>= 5.49 : 1`..`17.10 : 1` |
| `--ac-brand` / `--ac-on-brand` | `#0E6650` / `#FFFFFF` | `#3DC79B` / `#0B1210` | **Forest Jade / Mint Jade** khusus aksi utama brand |
| `--ac-accent-gold` | `#B58225` | `#E0B556` | Aksen **Burnished Gold** untuk double-rule Batik & highlight |
| `--ac-pos` / `--ac-neg` | `#0D6B4B` / `#B4233C` | `#3FD19C` / `#F07B8B` | Arah harga bullish/akumulasi & bearish/stop-loss (dipisah dari brand) |
| `--ac-warn` / `--ac-info` | `#8A5300` / `#1E5288` | `#E8B14A` / `#7DB9F2` | Peringatan delayed/R:R & konteks informasi netral |

### 3.2 Tipografi, Spasi, Radius, Z-Index & Isolasi CSS (`DS-CSS-001..003`)
- **Tipografi Self-Hosted (0 CDN eksternal, OFL-1.1):** `--ac-font-sans` (*Plus Jakarta Sans*), `--ac-font-mono` (*Geist Mono* / *JetBrains Mono*), input mobile `<768px` wajib `>= 16px` mencegah zoom paksa iOS.
- **Spasi (`Base 4px`) & Radius:** `--s-1..--s-16` (`4px` s.d. `64px`); `--r-xs: 4px`, `--r-sm: 6px`, `--r-md: 8px`, `--r-lg: 10px`, `--r-xl: 14px`, `--r-full: 9999px`.
- **Z-Index Ladder:** `base: 1`, `sticky: 20`, `rail: 30`, `topbar: 40`, `drawer: 60`, `popover: 80`, `modal: 100`, `toast: 120`, `tooltip: 140`.
- **Route-Scoped CSS Isolation (`REV-07` Fix):** Menolak jebakan `@layer legacy !important` CSS Cascade Level 5; Landing memuat CSS ringan terisolasi (`tokens.css + landing.css`), App Shell terpisah (`app-shell.css`, `chart-workstation.css`, `financial-workspace.css`), serta pengecualian `!important` dibatasi ketat pada `.sr-only`, `[hidden]`, `@media print`, dan `@media (prefers-reduced-motion: reduce)`.

---

## 4. Arsitektur Motion & Landing Creative Edition (`DS-P6-032..051`)

> Rincian penuh keyframe, observer, & metrik `rAF` berada di [`docs/design/V7_MOTION_SPECIFICATION.md`](docs/design/V7_MOTION_SPECIFICATION.md).

- **Token Waktu & Kurva (`public/css/tokens.css`):** `--ac-ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ac-ease-std: cubic-bezier(0.2, 0, 0, 1)`, `--ac-ease-spring: cubic-bezier(0.16, 1.12, 0.3, 1)`, `--ac-dur-micro: 150ms`, `--ac-dur-comp: 240ms`, `--ac-dur-overlay: 280ms`, `--ac-dur-route: 280ms`, `--ac-dur-hero: 680ms`, `--ac-stagger-step: 58ms`.
- **Landing Creative Edition (*Signature Batik Living Observatory & Cinematic Cockpit*, `DS-P6-039..051`):**
  1. **Two-Tier 3-Layer Hero Stage (`DS-P6-039`, `DS-P6-048..049`):** Headline bertopeng `.lp-h1-line / .lp-mask-inner` (`40ms/150ms`), satelit kiri (Screener 3 Horizon) & kanan (Napas Sektor + Kalkulator Lot) masuk ortogonal mengapit kanvas kokpit tengah, disertai alur SVG Batik `lpHeroFlowJade/Gold` & SMIL `<animateMotion>` yang ikut berhenti pada `syncSvgAnimations()`.
  2. **Kinetic Capability Ribbon & Sticky 5-Chapter Observatory (`DS-P6-040`, `DS-P6-043`, `DS-P6-050`):** Pita kapabilitas horizontal dengan pause otomatis + 5 bab observatorium (`01 Screener & Top 5` s.d. `05 Batas Risiko & Si Mata`) disertai rel vertikal scroll-linked (`#lpObsRailFill`) & WAAPI `MotionMini.animate`.
  3. **Interactive 8-Pillar Batik Compass & Verification Launchpad (`DS-P6-041`, `DS-P6-044..045`):** Menggantikan grid 4x2 dan "3 kartu langkah seragam" dengan kompas oktagon SVG berberkas sektor, bilah rasio SL vs TP1 dinamis kalkulator, & panel verifikasi Telegram 2-tahap + Surface Shield tombol ghost.
- **Runtime Lifecycle (`public/vendor/motion-mini.min.js` 8.6 KB MIT + `public/js/motion-controller.js`):** Jeda otomatis saat elemen offscreen (`IntersectionObserver`), `document.hidden`, `#lpMotionToggle` / `#appMotionToggle`, & `@media (prefers-reduced-motion: reduce)`. `ACMotion.observeWorkspaceInteractions()` menganimasikan sub-tab & dialog tanpa mengganggu kanvas chart.

---

## 5. Konsolidasi Evolusi V7 (Fase 1 s.d. Pre-Cutover) & Ringkasan 105+ Referensi

> Rincian kronologis lengkap `375` ID keputusan tersimpan di [`docs/design/V7_DESIGN_DECISION_HISTORY.md`](docs/design/V7_DESIGN_DECISION_HISTORY.md); seluruh `105` referensi (#001–#105) + `9` kelompok pasca-105 (`P106`–`P114`) terdokumentasi 100% (pakai & tidak pakai) di [`docs/design/V7_REFERENCE_CATALOG.md`](docs/design/V7_REFERENCE_CATALOG.md) dan [`docs/design/V7_REFERENCE_DECISION_MATRIX.md`](docs/design/V7_REFERENCE_DECISION_MATRIX.md).

- **Ringkasan Distribusi 105 Referensi Katalog (`#001`–`#105`):**
  - **`ADOPT` (`24`) & `ADOPT + ADAPT PATTERN` (`1` — `#058 NumberFlow`):** Library & tooling terpasang di produksi/QA/keamanan antara lain `#002 Anti-Slop`, `#003 Impeccable`, `#015 ui-ux-pro-max`, `#016 vercel-labs`, `#017 emilkowalski/skills`, `#025 SkillSpector`, `#044 Style Dictionary`, `#045 Motion (motion-mini.min.js)`, `#055 Floating UI`, `#056 Focus Trap`, `#061 TradingView Lightweight Charts v5`, `#066 Apache ECharts 6.x`, `#075 Tabulator`, `#076 TanStack Virtual`, `#081 Cytoscape.js`, `#086 Playwright`, `#090 Puppeteer`, `#091 Lighthouse`, `#094 axe-core`, `#097 pixelmatch`, `#098 Semgrep`, `#099 Gitleaks`, `#100 Trivy`, `#101 OWASP CheatSheet`.
  - **`ADAPT PATTERN` (`19`):** Pola arsitektural tanpa ketergantungan framework eksternal, terutama **`#104` & `#105` Trawangan (`KaleksananBarqi/trawangan`, Apache-2.0 + NOTICE #10)** yang menginspirasi header 1 baris, dock kanan tanpa tumpang-tindih kanvas, Magnet OHLC, serta `isEditableElement`, sambil menolak keras `pinets` (`AGPL-3.0`).
  - **`REJECT` (`37`) + `Superseded After Pilot` (`2` — `#001 Hallmark`, `#062 KLineChart`) + `OPTIONAL / UNUSED` (`22`):** Setiap pustaka copyleft (`#072 TradeX-chart GPL-3.0`, `#080 simple-datatables LGPL-3.0`, `#095 pa11y LGPL-3.0`), berbayar (`#079 AG Grid Enterprise`), bloat 3D/React (`Three.js`, `lenis`, `barba`), dan runner yang kalah di Pilot 3R (`KLineChart` v10 dikalahkan `LWC` v5.3.0) dicatat penolakannya secara eksplisit.
  - **Pasca-105 (`P106`–`P114`):** `jsPDF` (MIT), `Fontsource Plus Jakarta Sans & Geist Mono` (OFL-1.1), `@electric-sql/pglite@0.6.1` (Apache-2.0, scratch staging SQL saja), pola *Awwwards Financial Editorial*, `@supabase/supabase-js` + `market.sqlite`, API AI Multi-Provider, Bot Telegram API, Feed BEI/Yahoo/KSEI (`DS-SEC-005`), serta Oracle VPS PM2 + Cloudflare Tunnel + Vercel layout.

---

## 6. Spesifikasi Halaman Publik, Auth, 21 Rute Workspace & RBAC

> Detail penuh rute, state, sub-tab Portfolio (`7`), Pusat Akun (`6`), Pusat Bantuan (`6`), dan Konsol Admin (`11`) berada di [`docs/design/V7_FEATURE_SPECIFICATION.md`](docs/design/V7_FEATURE_SPECIFICATION.md).

1. **Halaman Publik & Legal (`/` .. `/404.html`):** `/`, `/landing`, `/masuk`, `/daftar`, `/reset-password`, `/bantuan-publik`, `/ketentuan`, `/methodology.html`, `/trust.html`, `/maintenance.html`, `/404.html`, `/register.html`. Semua halaman sekunder & error memiliki tautan eksplisit `← Kembali ke Beranda` ke `/` (`DS-P6-025`), sinkron `ac_theme`, serta `0` tautan GitHub pribadi (`DS-P6-026`..`028`).
2. **Auth & Safe Deep-Link Gate (`DS-P6-030`, `DS-P6-037`, `R6F-01`):** CTA privat di Landing mengarahkan tamu ke `/masuk?next=...`; pendaftaran menerbitkan kode referensi `AC-[A-F0-9]{6}` + kode rahasia Telegram Base32 `XXXX-XXXX` hanya bila payload server tervalidasi penuh (`10s` timeout + recovery 1-klik `Cek Lewat Masuk Akun`). `sanitizeSafeNextUrl` mengizinkan `/analisis-saham` & `/analisis` beserta query `ticker/tf/tab` sambil memblokir URL eksternal, CRLF, `@`, dan backslash.
3. **RBAC 6 Tier & Server-Side Stripping:** `GUEST` (`401`), `FREE` (Top 5 teredaksi `planRedactedForTier: true` & `403` Screener/Intraday/Riset), `PRO` / `VIP` / `LIFETIME` (perlindungan hak abadi `LIFETIME`), & `ADMIN` (`verifyActiveAdmin` fail-closed `503`/`403` pada error DB, akun hilang, atau pencabutan role di `206adf77`, serta proteksi UUID immutable `'budi'` `b9e519bf-c4fa-4c1c-9e78-fce4125aa310`).
4. **21 Rute App Shell (`public/js/app.js`):** Dashboard & Top 5 Cross-Horizon Lineage, Screener Resmi + Custom Screener (`lib/manual-screener.js`), Sektor Hot (11 sektor/79 grup), Catatan Admin, Analisis Saham / Chart Workstation, Bandarmologi (`D = ALL - Foreign`), Sinyal Intelijen, Broker Hunter, Insider KSEI (`Cytoscape.js` 4 tab), Ranking (963), Financial (`8Q/TTM` satuan `M`), Struktur Pasar (full paginasi + HSC fail-closed), Watchlist, Portfolio (7 tab akuntansi `1 Lot = 100`), Track Record & Strategy Lab (3 arah + Web Worker kausal Pure JS BEI + 20 Hazard), Kelola Keuangan (whitelist formula tanpa `eval()` + Touch Card mobile), Pusat Akun (6 tab + BYOK AES-256-GCM), Langganan VIP (`BCA 4231080125` live + kupon atomik + 11-char `VOUCHER_CODE_PEPPER`), Pusat Bantuan & Si Mata, Pattern Radar (`ADMIN`), dan Konsol Admin (`11` tab + Telegram Inbox).

---

## 7. Chart Workstation, Kontrak Matematika Indikator & Standar AntiSlop (`§106`–`§107` Kanonik)

### 7.1 Chart Workstation as First-Class Destination
Chart Workstation merupakan destinasi riset kelas satu (bukan sekadar sub-tab tersembunyi AI). Pintu navigasi dan paritas backward-compatible yang terikat kontrak:
- **Sidebar (`RESEARCH` / `Pasar & Riset`):** `#tabChartWorkstation` (`navigateTo('analisis', 'chart')`; membawa atribut `data-sidebar-page="chart"`, `data-analysis-tab="chart"`, `data-tab="chart"`).
- **In-shell lens:** `#tabChartWorkstationLens` (`switchAnalisisSubTab('chart')`; `data-subtab="chart"`).
- **Entri backward-compatible wajib tetap ada:** `#tabAnalisisChart` (`navigateTo('analisis', 'analisis-chart')`) dan `#tabAnalisisVision` yang berbagi state sub-tab `chart` (`active` & `aria-selected` tersinkron penuh dengan `#tabChartWorkstationLens`).
- **Handoff & Garis Rencana Trading (`Trading Plan Price Lines`):** `OpenChartWorkstation` / `root.openChartWorkstation(ticker, options)` meneruskan `preset` dan `planLevels` dari SSOT server (tanpa mengarang level di klien). Ketika rencana valid aktif, seri candlestick menggambar tepat 4 kunci (`entry`, `sl`, `tp1`, `tp2`) menggunakan `series.createPriceLine(...)` dengan `axisLabelVisible: true` (selalu membersihkan `__acPlanPriceLines` sebelum menggambar ulang; level hilang/non-finite/`<=0` menghasilkan nol garis).
- **Kebersihan UI Chart Fase 6 (`DS-P6-016..021`, `DS-P6-036`):** Lencana jargon `EXISTING_PARITY` / `PROPOSED` dihapus dan diganti label manusiawi (*Standar / Lanjutan / Menunggu Feed*); atomic swap `.is-loading` mencegah flash saat switch ticker/TF; 6 timeframe (`5m/15m/30m/1H/1D/1W`), 32 entri indikator, 10 alat gambar + Magnet OHLC + Undo/Redo/Lock/Hide/`localStorage` v2, 9 famili pola `BAR_CLOSE`, Bar Replay zero-future-leakage, dan Fullscreen `>= 90%`.

### 7.2 Kontrak Matematika Indikator Murni
1. **Relative Strength Index (RSI — Wilder Smoothing / RMA):** Wajib memakai **Wilder smoothing (RMA)** dengan **`alpha = 1 / period`** (`1 / n`), seeded dari rata-rata sederhana gain/loss `period` pertama, identik byte-per-nilai dengan modul referensi kanonik [`lib/daily-rsi.js`](lib/daily-rsi.js) lintas `public/chart-workstation.js`, `api/candles.js` (`calcRSI`), `api/quote.js` (`calcRSI`), dan `lib/chart-image-renderer.js` (`rsiSeries`). Deret dengan nilai non-finite gagal tertutup (`fail-closed`).
2. **Aturan Kemurnian SMA / EMA / CMF / ATR / Trading Plan / Tick BEI:**
   - **SMA / EMA / Bollinger / ATR / LPM (`DS-P6-038`):** Input non-finite (`NaN`/`Infinity`) diisolasi/dilewati secara aman pada `public/js/chart/indicators-engine.js`, tidak pernah diubah menjadi `0`.
   - **CMF (Chaikin Money Flow):** `0` adalah nilai valid (bila volume nol), bukan pengisi warmup; deret CMF wajib `undefined` selama **warmup** dan mulai pada indeks `period - 1`.
   - **Closed-Bar Only Trading Plan & R/R Gate:** Rencana trading hanya boleh membaca **closed bars** (mengecualikan *live candle* yang belum tutup). Gerbang minimum Risk/Reward adalah **`R/R >= 1.5`**; bypass pengujian `forceUnsafeRR` hanya boleh berjalan dengan opt-in test eksplisit `__allowTestForceUnsafe` (mustahil dipicu input pengguna).
   - **BEI & FCA Tick Size Ladder (`getIdxTickSize`):** Fraksi resmi BEI (`1/2/5/10/25`), sedangkan papan **FCA / Akselerasi** menggunakan **tick size `Rp 1`** (pembulatan harga positif tidak pernah `< Rp 1`).
3. **`V3_004` Historical Similarity (Fail-Closed):** Membandingkan jendela harga aktif terhadap histori memakai normalisasi **z-score** diikuti **Pearson correlation (NCC)** (`maxMatches = 5`, `minGap = floor(windowSize / 2)`). Jika histori kurang atau terdapat nilai non-finite, wajib mengembalikan `{ insufficientData: true, matches: [], consensusPath: [] }`.
4. **`V3_015` Volatility Cone (Fail-Closed):** Proyeksi kerucut volatilitas memakai penskalaan **`sqrt`-of-time** atas standar deviasi log-return harian (lookback default `60`, horizon `20` hari) untuk pita keyakinan **`z = 1.0`, `z = 1.645`, dan `z = 1.96`**, menjaga urutan monotonik (`lower <= mid <= upper`) setelah pembulatan tick BEI, atau gagal tertutup mengembalikan `{ insufficientData: true, dailySigma: null, bands: [] }`.

### 7.3 Standar Integritas Numerik **AntiSlop**
Prinsip **AntiSlop** melarang segala angka rekaan (*never invent numbers*) di seluruh lapisan UI, API, AI, dan Telegram:
- Nilai tidak tersedia wajib bernilai **`null`** atau `{ insufficientData: true }` di layer data, serta dirender jujur di UI menggunakan placeholder `--` (setara em-dash `'—'` sel tabel finansial kosong; **dilarang** memakai `0` untuk *"tidak diketahui"*).
- Dua mesin yang menghitung indikator sama wajib identik (*parity over convenience*); ketidaktersediaan feed (`ABBA` 0 bar penyedia, `^JKSE` volume nol) dinyatakan jujur beserta penyebabnya.

---

## 8. Arsitektur Backend, Database (`SQLite` + `Supabase`) & Integrasi Eksternal

- **Dual-Store & API Consolidated Layout (`<= 13` Top-Level Functions di `api/`):** Rute Workspace V7 disalurkan melalui [`api/workspace.js`](api/workspace.js) -> [`lib/workspace-4rb-service.js`](lib/workspace-4rb-service.js), [`lib/workspace-4rc-service.js`](lib/workspace-4rc-service.js), [`lib/workspace-4r-cde-service.js`](lib/workspace-4r-cde-service.js), [`lib/support-workspace-service.js`](lib/support-workspace-service.js), dan [`lib/admin-workspace-service.js`](lib/admin-workspace-service.js). Endpoint legacy langsung (`api/pattern-radar.js`, `api/bandarmologi.js`, `api/intel.js`, `api/backtest.js`, `api/fast-bundle.js`) menegakkan autentikasi aktif fail-closed (`a24a6e2d`).
- **SQLite Pasar BEI (`market.sqlite`):** Mode WAL sehat (`PRAGMA integrity_check(1) = ok`, `315,032` `market_rows`), disegarkan tanpa menimpa tanggal silang sumber berbeda (`two clocks`: OHLCV vs Arjum broksum).
- **Supabase Atomik (`V7_SUPABASE_MIGRATION_BUNDLE.sql` & `V7_SUPABASE_MIGRATION_ROLLBACK.sql`):** Menambah `10` tabel/kolom/RPC V7 secara atomik dalam satu transaksi (`user_screener_presets`, `user_ai_credentials`, `user_chart_analysis_usage`, `admin_notes`, `admin_note_edits`, `admin_device_approvals`, `user_trading_journal`, `system_feature_rollouts`, `app_user_google_links`, `app_user_oauth_states`, `app_users.role/session_revoked_at`, `user_entitlements.trial_kind`, serta RPC trial/oauth/budi guard) + **100% lulus paritas skema & rollback di staging `@electric-sql/pglite@0.6.1`** (`PG_STAGING_ALL_PASS`).
- **Kejujuran Layanan Eksternal:** Multi-provider AI (`Gemini` teruji live `/v1beta/models` HTTP 200 dengan `0` kuota terpakai), Telegram Bot (`messageId: 377` admin DM teruji; tanpa broadcast massal), serta Pembayaran Transfer Bank (`BCA / 4231080125 / Budi Kuatno`) dari Supabase `subscription_payment_settings`.

---

## 9. Verifikasi, Keterbatasan Jujur & Keterlacakan Akhir

- **Gerbang Regresi & Kualitas:** `npm run validate:syntax`, `node tools/repo-security-audit.js` (`0` temuan), `npm run test:smoke` (`75` suite), seluruh **`17` suite V7** (`test/v7-*.test.js`), `test/fix-23-design-md-chart-and-indicator-contract.test.js`, `test/fix-26-master-fix-report-integrity.test.js`, Chrome responsive `320..1920px` + `Zoom 200%`, `axe-core` WCAG 2.2 AA (`0` Critical/Serious), serta Lighthouse (`/` `97/100/100/100 CLS 0`).
- **Keterbatasan Terbuka & Status Cutover:** Eksekusi `V7_SUPABASE_MIGRATION_BUNDLE.sql` pada Supabase produksi menunggu eksekusi Owner via Supabase Dashboard SQL Editor (`ACC Cutover` + `"SQL Migrasi Selesai — Lanjut Cutover"`); feed `4H` intraday & `Full 8-Pillar Multi-Year Backtest` tetap `DEFERRED`/`BLOCKED`; backlog minor pra-V7 tercatat jujur di [`V8_V9_BACKLOG.md`](file:///D:/AUTO_CUAN_V7_PLANNING/V7_FINAL_DEPLOYMENT/V8_V9_BACKLOG.md).

---

## 10. Tabel Ringkas `51` Keputusan Fase 6 & `6` Keputusan Pra-Cutover (`DS-P6-001`..`051` + `DS-PC-001`..`006`)

*(Seluruh `318` keputusan warisan `DS-BRAND-001`..`DS-3RE-024` juga terindeks lengkap beserta status aktif/digantikan pada [`docs/design/V7_DESIGN_DECISION_HISTORY.md`](docs/design/V7_DESIGN_DECISION_HISTORY.md).)*

| ID | Area | Ringkasan Keputusan Terkini |
|---|---|---|
| `DS-P6-001` | Creative Direction | Mengadopsi **Batik Tulis Living Broadsheet & Interactive Cockpit** (`ENERGY 3/RHYTHM 3/MOTION 3` di Landing). |
| `DS-P6-002` | Anti-Slop Clean Brand | Seluruh publikasi HTML/UI menyeragamkan **`Auto Cuan`** (`0` `Auto-Cuan`, `0` `"V7"`, `0` `U+2014`). |
| `DS-P6-003` | Signature Ink Motion | Elemen hero garis kembar Batik Ledger dan jalur kurva memakai GPU `transform`/`stroke-dashoffset` composited. |
| `DS-P6-004` | Interactive Demo 4-Tab | Landing menyediakan demo nyata interaktif 4 kapabilitas (`Screener 3 Horizon`, `Chart Konteks + Plan`, `Bandarmologi & Insider`, `Napas Sektor & Si Mata`). |
| `DS-P6-005` | Scroll Storytelling | `[SUPERSEDED BY DS-P6-039..047]` Awal Fase 6 memakai grid 4x2 & 3 langkah sebelum diubah ke Living Observatory & Batik Compass. |
| `DS-P6-006` | Honest Live Boundary | Landing tidak memalsukan ticker real-time acak atau win rate; seluruh angka memakai data EOD terverifikasi + disclosure timestamp. |
| `DS-P6-007` | Resource Lifecycle | Dekorasi/parallax berhenti saat keluar viewport (`IntersectionObserver`) dan saat `document.hidden`; nol `rAF` idle loop tak terbatas. |
| `DS-P6-008` | Accessibility & Pause Motion | Mendukung `@media (prefers-reduced-motion: reduce)` secara penuh plus tombol jeda `#lpMotionToggle` / `#appMotionToggle`. |
| `DS-P6-009` | Unified Pre-Paint Theme Boot | `/js/theme-boot.js` seragam memuat `ac_theme` (migrasi `autocuan_theme`) di seluruh halaman sebelum paint -> `0` FOUC. |
| `DS-P6-010` | Ketentuan & Risiko Redesign | `public/ketentuan.html` memakai design system kanonik (`tokens.css` + `public-pages.css`), TOC sticky + scroll-spy active bar, `ac_theme` toggle. |
| `DS-P6-011` | Form Draft Preservation | Tautan `/ketentuan` pada form `/daftar` dibuka aman + cache draf non-sensitif sementara di `sessionStorage` agar input form tidak hilang. |
| `DS-P6-012` | Methodology & Trust Parity | `methodology.html` & `trust.html` mendukung tema Light/Dark terpadu, bebas grid latar AI, bebas em-dash & panah emoji. |
| `DS-P6-013` | Maintenance, 404 & Register Parity | `maintenance.html`, `404.html`, & `register.html` bermigrasi penuh ke token `Limestone / Obsidian`, bebas tanggal statis usang. |
| `DS-P6-014` | Workspace Slow-Load Skeleton | Rute lambat seperti `#insider` & `#admin-console` menampilkan skeleton shimmer terstruktur saat memuat (`> 115ms`), dijaga `MutationObserver`. |
| `DS-P6-015` | Session Badge Fallback Fix | `#sessionUserBadge` membaca `(user.username || user.name || 'Anggota') + ' · ' + role` sehingga tidak pernah merender literal `undefined`. |
| `DS-P6-016` | Indicator Manager Scrub | Menghilangkan badge developer `EXISTING_PARITY` / `PROPOSED` dari UI Indicator Manager dan menggantinya dengan label bisnis bersih. |
| `DS-P6-017` | Screener Table Column Fit | Merapikan proporsi lebar tabel & Inspector Screener 1440px agar kolom `R:R` dan badge `ACTIVE` tidak terpotong di sisi kanan. |
| `DS-P6-018` | Chart Axis & Marker Clutter Control | Mengurangi penumpukan tag sumbu kanan & deduplikasi marker pola tumpang-tindih agar plot utama candlestick lega terbaca. |
| `DS-P6-019` | Drawing Tool Ergonomics | Toolbar alat gambar menampilkan indikator alat aktif + ringkasan koordinat/aksi (Edit/Hapus/Undo/Redo/Lock/Hide/Clear) tanpa tebakan. |
| `DS-P6-020` | Chart MTF Race & Memory Guard | `AbortController` + monotonic `requestGen` divalidasi stres switch ticker/TF cepat + audit heap & jumlah listener/canvas konstan. |
| `DS-P6-021` | Panel Toggle & Fullscreen Alignment | Tombol `Tutup Panel` & kontrol fullscreen Chart konsisten di atas dan mempertahankan state ticker/TF/indicator/drawings saat keluar masuk. |
| `DS-P6-022` | Auth Form & Tab Motion Polish | Pindah tab Masuk/Daftar/Reset memakai sliding active indicator dan penyesuaian tinggi halus tanpa layout shift besar. |
| `DS-P6-023` | Interactive Control Audit Standard | Setiap tombol/tab/modal/filter/form lintas 21 menu + halaman publik diaudit fungsi nyatanya di Chrome live. |
| `DS-P6-024` | Performance & Anti-Slop Hard Gate | Lighthouse Landing >= 90, `CLS <= 0.1`, `0` console error, `0` overflow `320..1920px`, `0` `axe-core` critical/serious, `0` UI `U+2014`. |
| `DS-P6-025` | Explicit Back-to-Landing Navigation | Seluruh halaman publik, autentikasi, legal, error, dan gate tak-terautentikasi menyediakan tautan eksplisit `← Kembali ke Beranda` ke `/`. |
| `DS-P6-026` | Private Repository Exposure Boundary | Nol tautan, URL mentah, badge CodeQL/branch-protection, atau nama repositori GitHub pribadi pada aset publik maupun metadata runtime web. |
| `DS-P6-027` | First-Party Security Disclosure | `public/.well-known/security.txt` dan `/trust` memakai kanal resmi pihak pertama `https://autocuan.web.id/bantuan-publik` tanpa alamat email rekaan. |
| `DS-P6-028` | Runtime GitHub Independence | `lib/webhook-alert-engine.js` memakai opsi override `avatarUrl` / env `DISCORD_AVATAR_URL` / fallback `https://autocuan.web.id/favicon.ico`. |
| `DS-P6-029` | Legacy Route & Preview V7 Unification | Seluruh rute publik & workspace/legacy melayani shell V7 (`landing.html` / `app.html`), dengan penonaktifan preview di mode produksi. |
| `DS-P6-030` | Landing & Direct URL Auth Gate | CTA "Buka Chart Workstation Penuh" & tautan fitur privat memeriksa sesi aktif secara nyata dan meneruskan `?next=...` aman. |
| `DS-P6-031` | Root DESIGN.md Synchronization | Root `D:\auto-cuan-4ra\DESIGN.md` menjadi dokumen tunggal kanonik V7 (spesifikasi pre-V7 diarsipkan di `docs/archive/DESIGN_PRE_V7_v1.1.md`). |
| `DS-P6-032` | Unified Motion Design Tokens | Token kanonik motion terpusat di `public/css/tokens.css` (`--ac-ease-out`, `--ac-ease-std`, `--ac-ease-spring`, `--ac-dur-*`, `--ac-stagger-step`). |
| `DS-P6-033` | Landing Hero Signature Choreography | `.lp-hero-seq` melakukan reveal bertahap + garis SVG Batik (`stroke-dashoffset`) dengan fallback `opacity >= 0.25`. |
| `DS-P6-034` | Distinct Scroll Storytelling Modes | Seksi Landing membedakan `[data-reveal="stagger-grid"]`, `split-desk`, & `timeline-steps` + top scroll progress `#lpScrollProgress`. |
| `DS-P6-035` | Global Lifecycle & DOM Re-render Motion Hook | `/js/motion-controller.js` `ACMotion.observeWorkspaceInteractions()` menganimasikan sub-tab & modal tanpa merender ulang `<canvas>` atau `<tr>`. |
| `DS-P6-036` | Chart Atomic Swap Without Flash | `WorkstationController.redrawAll()` menahan tampilan kanvas saat `fetchMarketPayload` berjalan (`.is-loading`) sebelum `destroyCharts()`. |
| `DS-P6-037` | Safe Auth Next-URL Deep-Link Allowlist | `sanitizeSafeNextUrl` pada `public/js/auth-public.js` mengizinkan `/analisis-saham` & `/analisis` sambil memblokir URL luar/CRLF/`@`/`\\`. |
| `DS-P6-038` | Indicator Missing-Bar NaN Isolation | `indicators-engine.js` melindungi `ema()`, `rsi()`, `atr()`, & `bandarLpm()` terhadap bar kosong/`NaN`/`Infinity` tanpa mengubah rumus Wilder. |
| `DS-P6-039` | Cinematic Two-Tier 3-Layer Hero Stage | Tajuk Editorial Masked Typography memayungi 3 lapis kokpit nyata interaktif sekaligus (`Chart Center + Screener Left + Sector/Lot Right`). |
| `DS-P6-040` | Sticky 5-Chapter Product Observatory | Scrollytelling menempel (`>=960px`) & tab deck (`<=959px`) menampilkan 14 kapabilitas dengan label jujur `Aktif` vs `Menunggu Feed`. |
| `DS-P6-041` | Interactive 8-Pillar Batik SVG Compass | Kompas oktagon SVG Batik Tulis menggantikan grid kotak 4x2 untuk mengeksplorasi metodologi 8 Pilar secara interaktif. |
| `DS-P6-042` | Desktop Pointer Perspective Depth | Lapisan Stage Hero merespons pointer fine (`<= 2.5 deg` GPU-only) dan berhenti saat touch, offscreen, atau `ac-motion-paused`. |
| `DS-P6-043` | Kinetic Capability Ribbon | Pita kapabilitas horizontal beranimasi pelan, berhenti otomatis saat hover/focus/pause/reduced-motion, tanpa statistik rekaan. |
| `DS-P6-044` | Asymmetric Verification Launchpad | Pratinjau Telegram OTP dua gerbang + panel ajakan registrasi/login menggantikan pola 3 kartu langkah seragam. |
| `DS-P6-045` | Calculator R:R Proportion Strip | `#lpCalcOutputCard` menampilkan bilah visual Risiko (SL) vs Imbal Hasil (TP1) pasca-biaya & tick BEI dinamis selaras `ACSizing`. |
| `DS-P6-046` | Dual-Theme Cinematic Calibration | Menyetel palet Stage *Limestone/Obsidian + Forest Jade + Burnished Gold* agar kontras WCAG AA (`>= 4.5:1`) terjaga di Light & Dark. |
| `DS-P6-047` | Bundle Motion-Mini WAAPI (`8.6 KB`) | Mengaktifkan `/vendor/motion-mini.min.js` (MIT lokal teraudit `#045`) bersama WAAPI & CSS Keyframes tanpa CDN eksternal. |
| `DS-P6-048` | Masked Headline Reveal & Orthogonal Satellites | Pembungkusan `.lp-h1-line / .lp-mask-inner` (`40ms/150ms`) & masuk lateral satelit kiri/kanan (`lpSatLeftIn` / `lpSatRightIn`). |
| `DS-P6-049` | Living SVG Flow Conduits & Multi-Depth Parallax | Aliran Batik `lpHeroFlowJade/Gold`, paket SMIL `<animateMotion>` yang ikut dijeda `syncSvgAnimations()`, & paralaks kursor/scroll. |
| `DS-P6-050` | Scroll-Linked Observatory Spine & Compass Beam | Rel progres vertikal `#lpObsRailFill`, arus SVG 5 bab, sorot sektor kompas `.lp-cmp-beam`, & stagger daftar indeks. |
| `DS-P6-051` | Smooth Theme Calibration & Surface Scrim Safety | Transisi `lp-theme-switching` (`280ms`), pelindung tombol ghost (`color-mix 88%`), `scroll-margin-top: 76px`, & redaman backdrop mobile. |
| `DS-PC-001` | Legacy Direct API Auth Hardening | `a24a6e2d` / `25fa0a9c`: Handler legacy langsung (`/api/pattern-radar`, `/api/bandarmologi`, `/api/intel`, `/api/backtest`, `/api/fast-bundle`) menegakkan autentikasi aktif fail-closed. |
| `DS-PC-002` | Guest Reset-Password `401` Fix | `a3a8670c`: Guest tanpa cookie menerima HTTP `401` deterministik pada pemeriksaan `session-status` sambil menjaga `503` saat DB absen untuk sesi valid. |
| `DS-PC-003` | Live Supabase Schema Alignment & Bank Transfer | `e65a5751`: Menghapus kueri kolom tidak eksis `app_users.is_admin`/`telegram_user_id`; prioritas baca `subscription_payment_settings` (`BCA 4231080125`); resolve `userTelegramChatId` akurat. |
| `DS-PC-004` | Legacy 11-Char Voucher Pepper Compatibility | `47352363`: Kalibrasi batas min `VOUCHER_CODE_PEPPER` (`>= 8` karakter) agar kompatibel dengan pepper Vercel `11` karakter tanpa memutus voucher live. |
| `DS-PC-005` | Atomic Migration Bundle & PGlite Staging Parity | Unifikasi `10` tabel & RPC ke satu transaksi `BEGIN...COMMIT`, UUID `budi` imutabel, & verifikasi rollback 100% di `@electric-sql/pglite@0.6.1`. |
| `DS-PC-006` | Strict Fail-Closed `verifyActiveAdmin` | `206adf77`: Kegagalan DB / DB absen di prod mengembalikan `503 ADMIN_DB_UNAVAILABLE`, akun absen `403`, dan role dicabut ke `member` segera ditolak `403`. |
| `DS-HF-001` | V6.5 Client Prehash Compatibility | `public/js/auth-public.js`, `public/register.html`, `api/bot-register.js` diselaraskan memakai `_autocuan_salt_2024` sebelum scrypt/legacy verify agar akun existing termasuk `budi` dapat login mulus. |
| `DS-HF-002` | Admin 3/3 Device Approval Polling & Sync | `#loginDeviceApprovalPanel` mem-poll `/api/login-user?action=device-approval-status` dan `lib/admin-device-approval.js` menyinkronkan status `admin_device_approvals` dari Supabase lintas proses PM2. |
| `DS-HF-003` | Server-Side Screener Privacy Lockdown | `lib/screener-auth.js`, `api/landing-snapshot.js`, `api/screener.js`, `api/top5-radar.js`, `api/sector-hot.js` menegakkan session+entitlement gate & `Cache-Control: private, no-store`; `0` hasil Screener diekspos ke Guest. |
| `DS-HF-004` | Sticky Navbar Z-Index & Breakpoint Fix | `.lp-nav-wrap` memakai `z-index: var(--z-topbar, 40)` (menggantikan `--z-header` tidak terdefinisi), `scroll-padding-top: 88px`, dan collapse rapi ke drawer pada `<= 1060px`. |
| `DS-HF-005` | Same-Tab Legal Navigation + Non-Sensitive Draft | `#regTermsLink` dan `#ketentuanBackToRegisterBar` bernavigasi di tab yang sama (`/daftar` <-> `/ketentuan?from=daftar`) dengan penyimpanan sementara hanya untuk `username`, `email`, `terms` (0 password/OTP). |
| `DS-HF-006` | Ultra Motion Benchmark Chart Showcase | Mengganti tabel Screener Landing dengan kokpit Chart Benchmark (`BBCA`, `BMRI`, `BBRI`, `TLKM`, `ASII`), volume histogram, EMA20/50, Area S/R Demo, Demo Garis Tren interaktif, Canvas2D `#lpAmbientCanvas` scroll-reactive, dan `.lp-desk-spotlight`. |
| `DS-HF-007` | Asset Query-String Cache Busting (`?v=`) | Seluruh tautan CSS/JS pada 9 halaman HTML publik & workspace diberi `?v=20261202v7r2` karena Cloudflare Browser Cache TTL meng-override `max-age=0` menjadi `14400` detik (4 jam). |
| `DS-HF-008` | Pre-PR#960 Unpeppered Fallback + CAS Upgrade | `public/js/auth-public.js` + `api/login-user.js` tetap mengutamakan prehash V6.5 (`_autocuan_salt_2024`), dengan fallback aman `fallbackPasswordHash` + upgrade atomik CAS ke `k1` scrypt agar pengguna periode `f8104912` tidak terkunci. |
| `DS-HF-009` | V7 `/?reset_token=` Recovery Routing & Gmail Reset | `tools/local-dev-server.js` dan `public/js/landing.js` meneruskan `/?reset_token=...` ke `/reset-password?reset_token=...`, sementara `request-password-reset` menerima username maupun Gmail dan menampilkan panel konfirmasi `@AutoCuanVerificationBot`. |
| `DS-HF-010` | Unauthenticated Public Support Status & 2-Way Reply | `/bantuan-publik` + `lib/support-workspace-service.js` mendukung pengiriman tiket `Kendala Masuk Akun`, cek status + balasan admin (`PUB-*` + email), follow-up tamu tanpa login, serta balasan Admin di Tab `Support Inbox`. |
| `DS-HF-011` | Landing Canvas2D DPI Bitmap Init Order | `public/js/landing.js` menandai `.lp-hero.is-inview` dan memanggil `resizeAmbientCanvas()` sebelum `syncSvgAnimations()` sehingga kanvas merender pada resolusi penuh `1440x1004` alih-alih default `300x150`. |

---

## 11. Perkembangan V7.5-B & V7.5-BR: Chart Workstation & Navigasi Cepat (`DS-V75B-001` .. `DS-V75B-012`)

> Pembaruan bertahap V7.5-B menjaga utuh seluruh fondasi V7 (5 mode, 6 timeframe, 32 indikator, 10 alat gambar, Dual 1D+1H, Replay point-in-time no-lookahead, TradingView Lightweight Charts v5.3.0 Apache-2.0, RBAC Trading Plan), sambil menyempurnakan siklus DOM, performa, ergonomi kanvas, Dual mode, alat gambar, dan Command Palette `Ctrl+K`. (Snapshot awal V7 tetap diarsipkan utuh di `D:\AUTO_CUAN_V7_PLANNING\00_BASELINE_V7\DESIGN.md`.)

| ID | Area | Ringkasan Keputusan V7.5-B |
|---|---|---|
| `DS-V75B-001` | Incremental DOM & Chart Teardown Integrity | `WorkstationController` memisahkan `ensureShellMounted()` (render & listener toolbar 1x) dari slot terisolasi (`#cwUnivPopHost`, `#acCwIndModalHost`, `#cwFocusBannersHost`, `#cwReplayBar`, `#acCwInspectorBody` `[hidden]`) dan selalu membersihkan `ResizeObserver`, `drawingSession`, timer, dan LWC chart sebelum rebuild sehingga toggle inspector & popup berulang memiliki 0 kebocoran listener/observer. |
| `DS-V75B-002` | Bounded Candle Cache & In-Flight Abort | `fetchCandlesCached()` (LRU maks 16 entri) dan `AbortController` per request/dual/universe menghilangkan refetch redundan saat switch `Dual 1D+1H <-> 1 Kanvas` serta mencegah race condition. |
| `DS-V75B-003` | Responsive Chart Geometry, Mode Pro & LPM Isolation | Mode `Pro` dikurasi ke 3 sub-pane awal (`volume_bars`, `rsi14`, `macd`, tetap mempertahankan seluruh 32 indikator di Manager), tinggi kontainer `.ac-cw-chart-box` (`--ac-cw-chart-h`) diskalakan dinamis sesuai jumlah sub-pane, `bandar_lpm` diisolasi ke `priceScaleId: 'lpm'`, dan rentang bar awal dihitung responsif sesuai lebar viewport (`computeInitialVisibleBars`) dengan pelestarian `visibleLogicalRange` antar preset bertimeframe sama. |
| `DS-V75B-004` | Equal-Citizen Dual 1D+1H Charts | `dualChartA` (1D) dan `dualChartB` (1H) berbagi `buildChartOptions()` (grid, crosshair Normal, format waktu WIB), jendela bar responsif, readout OHLCV per panel saat crosshair bergerak, serta panel Inspector kontekstual aktif. |
| `DS-V75B-005` | Replay Bar & WIB Transparency Separation | `#cwReplayBar` menggunakan kelas `.ac-cw-replay-bar` terpisah agar tidak bertabrakan dengan `.ac-cw-ohlcv-head` di mode Layar Penuh; `#cwSourceBadge` memisahkan cutoff Replay WIB dengan timestamp terbaru dataset. |
| `DS-V75B-006` | O(1) Crosshair Lookup Performance | `subscribeCrosshairMove` memakai pre-indexed `candleByKey` / `rsiIdxByKey` Map serta deduplikasi bar-key sehingga gerakan kursor di atas kanvas berjalan konstan O(1) tanpa scan array atau re-parse DOM berulang. |
| `DS-V75B-007` | Drawing Selection, Anchor Drag, Individual Delete & Inline Note | `ACDrawingEngine` mempertahankan `pointer-events: none` di `<svg>` (agar pan/zoom LWC tetap mulus) namun mengaktifkan hit-target & drag handle (`p1`/`p2`/body) di setiap `<g data-draw-id>`, tombol `#cwDeleteDrawBtn` & tombol `Delete`/`Backspace` (dengan Undo/Redo & sanitasi SVG), serta popover editor catatan non-blokir `.ac-cw-note-pop`. |
| `DS-V75B-008` | Ctrl+K Command Palette & Ticker Popover Keyboard Polish | Pencarian `Ctrl+K` memprioritaskan kecocokan ticker persis di urutan teratas, mendukung navigasi `ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Escape`, highlight `.is-active` + `scrollIntoView`, guard IME `isComposing`, `AbortController`, hint keyboard, serta pemulihan fokus elemen pemicu saat ditutup; kontrol pilih emiten chart juga mendukung navigasi keyboard lengkap & lebar responsif `clamp(320px, 34vw, 400px)`. |
| `DS-V75B-009` | Preset Pro Klasik (15 Lapisan) & Kontrol Ekspose | Menambahkan tombol `#cwIndProClassicBtn` dan API `applyProOriginalPreset()` agar seluruh 15 lapisan Pro V7 original dan 32 indikator tetap dapat diakses langsung di samping default Pro kurasi 3 sub-pane. |
| `DS-V75B-010` | Perbaikan Boundary Nol-Volume `rvol_rolling` Intraday | `ACIndicatorsEngine.rvolRolling()` mensyaratkan minimal `Math.max(3, Math.ceil(period * 0.5))` bar volume positif alih-alih seluruh 20 bar berurutan agar seri RVOL Rolling `1H` BEI terhitung akurat tanpa membuang jendela akibat slot opening/closing `volume = 0`. |
| `DS-V75B-011` | Hardening Cache Candle Terikat Sesi, TTL, Koalesensi & Logout | `fetchCandlesCached()` menggunakan kunci terisolasi sesi/peran (`userId:role|ticker|tf`), TTL intraday 60 detik / EOD 180 detik + validasi rollover tanggal WIB, koalesensi fetch in-flight (`inFlightCandleFetches`), eviksi LRU maks 16 entri, tombol `#cwRefreshBtn`, serta pembersihan `clearCache()` saat logout/pergantian identitas. |
| `DS-V75B-012` | Normalisasi Kanonik `IHSG` & Fail-Closed Ticker Invalid | `^JKSE`, `JKSE`, `JCI`, `COMPOSITE` dinormalisasi kanonik menjadi `IHSG` lintas backend (`normalizeTickerParam`, `stocks-search`, `/api/chart/universe`), `Ctrl+K`, URL `#route?ticker=...`, Dashboard (`#dashGoIhsgChartBtn`), dan Chart; ticker invalid mengembalikan HTTP `400 INVALID_TICKER` + panel pemulihan `#cwResetBbcaBtn` tanpa fallback diam-diam ke `BBCA`. |

---

## 12. Perkembangan V7.5-C: Penyempurnaan Fungsional Data, Insider, Financial, Free Float & Konsol Admin (`DS-V75C-001` .. `DS-V75C-008`)

> Pembaruan V7.5-C menjaga seluruh fondasi V7 & V7.5-B/BR tetap utuh (termasuk 32 indikator, 10 alat gambar, 9 keluarga pola chart, Dual 1D+1H, Replay WIB, RBAC, dan baseline V7 immutable `3631d5c8...`), sambil menyelesaikan akar masalah akurasi dan keterbacaan pada Insider (4 tab + Cytoscape + entity resolution), Struktur Pasar (restorasi upload KSEI vs Lampiran BEI + normalisasi sektor), Financial, Bandarmologi, Konsol Admin (11 tab + kupon Supabase + kuota + sesi online), dan kalibrasi skor Pattern Radar.

| ID | Area | Ringkasan Keputusan V7.5-C |
|---|---|---|
| `DS-V75C-001` | Entity Resolution & Cytoscape Insider 4 Tab | `lib/workspace-4rc-service.js` menyamakan identitas entitas legal dalam emiten yang sama secara konservatif (`normalizeSameTickerEntityKey`: menyatukan `WIDODO MAKMUR PERKASA TBK, PT` <-> `WIDODO MAKMUR PERKASA` serta 12 transaksi `PENDANAAN EFEK INDONESIA` di `WMUU` tanpa menggabungkan firma berbeda), mem-parse `changes_value`/`price_formatted`/`broker_code`/`badges`, memisahkan `changePctPoints` (% poin) dari perubahan lembar pada Tab Perubahan Kepemilikan, menghapus tombol debug `Uji Kosong`, menambah search/filter beli-jual/fit/center/fullscreen & Inspektor berhistori transaksi, serta membersihkan `ResizeObserver`/`MutationObserver` saat unmount. |
| `DS-V75C-002` | Preservasi Flag Kendali KSEI & Normalisasi Sektor | `lib/ksei-ownership-store.js` mempertahankan `controllerOrAffiliate` (`CONTROLLER`/`AFFILIATE`) & `investorSlug` tanpa menganggap `>=20%` otomatis pengendali, menormalkan typo sektor `Infrastrucures` menjadi `Infrastructure` lintas KSEI, Ranking, Sektor Hot, dan Struktur Pasar, serta memetakan `L`/`D` vs `F`/`A` secara konsisten. |
| `DS-V75C-003` | Restorasi Upload Struktur Pasar KSEI vs Lampiran BEI | Menyatukan pratinjau, validasi skema (duplikat ticker, kode invalid, rentang 0-100%, dif sebelum/sesudah, laporan emiten absen), penyimpanan ber-backup, dan rollback untuk Sumber A (`KSEI JSON`) dan Sumber B (`Lampiran Free Float Resmi BEI JSON/CSV`) melalui `api/admin/struktur-pasar/upload.js` + `meta.js` serta UI Tab 7 Konsol Admin (menghindari batas jumlah fungsi Vercel dan mengamankan `spawn('sh')` pada Windows). |
| `DS-V75C-004` | Rekonsiliasi Free Float & Kelengkapan Laporan Keuangan | `market-structure/detail` menampilkan berdampingan `Angka Resmi BEI`, `Estimasi KSEI`, dan `Snapshot Fundamental` (`WMUU` `47,78%` per `2026-10-30` vs `48,83%` per `2026-09-30`); `/api/workspace/financial` & `ranking-financial-structure.js` menambahkan diagnostik `completeness` (`PARSIAL_TERVERIFIKASI` vs `LENGKAP`, sektor perbankan vs korporasi, basis BVPS `book_value_per_share` vs `bvps`, dan nol substitusi untuk `avgFreeFloatPct`). |
| `DS-V75C-005` | Keterbacaan Bandarmologi & Sumbu Grafik | Menyatukan input+datalist `#banTickerInp`, mengganti label kode teknis mentah dengan status bahasa Indonesia yang jelas + detail provenance terlipat, menjelaskan tabel penjual kosong (`sellerEmptyReason`), memperbaiki ringkasan Beli vs Jual, dan memformat sumbu Y grafik Multi-Jendela agar tick tidak duplikat (`-300 jt`, `-600 jt`, `-1,2 M`). |
| `DS-V75C-006` | Konsol Admin: Sesi Online, Kupon Supabase & Kuota Upstream | Menambahkan heartbeat autentikasi ringan (`POST /api/workspace/heartbeat`), membaca `onlineUsers.summary.online_now` & `.rows`, menyatukan Kupon/Voucher Tab 5 ke tabel Supabase `subscription_vouchers` (`create_subscription_voucher` RPC ber-hash SHA-256 + hint, fail-closed saat DB error), memulihkan pelestarian `upstreamDailyLimit` saat `upstreamUsedToday === 0` (`lib/quota-state.js`), menampilkan peringatan `operationalTelemetry.issues`, memisahkan batas terverifikasi (`quota-limit`/`quota-state`) vs kebijakan lokal, menampilkan kesehatan SQLite aktual di atas arsip `completeness/latest.json`, dan menghubungkan Tab 9 & 10. |
| `DS-V75C-007` | Kalibrasi Skor Struktural Pattern Radar | `api/pattern-radar.js` dan `/api/workspace/pattern-radar` mengganti angka keyakinan statis (`90.0`/`94.2`/`91.5`) dengan kalibrasi kontinu berbasis deviasi rasio Fibonacci XABCD, status konfirmasi, rasio R:R, kedekatan breakout/level, dan konfirmasi volume tanpa mengubah 9 keluarga pola atau logika Chart Workstation. |
| `DS-V75C-008` | Konsistensi Antarmuka Anti-Slop & Mobile `320px..1920px` | Melebarkan kotak pencarian Sinyal Intelijen & Graf Insider agar placeholder tidak terpotong, merapikan kontrol tanggal/seleksi, memastikan `0` page horizontal overflow di `320..1920px` dan `prefers-reduced-motion: reduce`, serta zero U+2014 (`—`) di berkas UI. |

---

## 13. Perkembangan V7.5-D: Global UI/UX, Motion, Keyboard & All-Pages Refinement (`DS-V75D-001` .. `DS-V75D-006`)

> Pembaruan V7.5-D menjaga utuh seluruh fondasi V7 (`3631d5c8b7fe4c5ef9afcd89aff0473a29f67d7b3ae6ea05e90787d81e6f80e3`), V7.5-B/BR (`DS-V75B-001..012`), dan V7.5-C (`DS-V75C-001..008`), serta menyempurnakan token durasi motion, interupsi transisi cepat, tab stabil tanpa pergeseran layout, navigasi keyboard global `[role="tablist"]`, keterbacaan graf Insider, ergonomi Kelola Keuangan, dan kelancaran Pusat Akun serta Konsol Admin 11 tab.

| ID | Area | Ringkasan Keputusan V7.5-D |
|---|---|---|
| `DS-V75D-001` | Kalibrasi Token Motion & Interupsi Transisi | `tokens.css` & `motion.css` menyetel durasi responsif (`--ac-dur-hover: 100ms`, `--ac-dur-tab: 165ms`, `--ac-dur-dropdown: 150ms`, `--ac-dur-modal: 190ms`, `--ac-dur-sidebar: 210ms`, `--ac-dur-route: 200ms`); `ACMotion.replayClass` membatalkan timer animasi sebelumnya (`__acAnimTimers`) saat pengguna berpindah cepat agar bebas tumpukan animasi. |
| `DS-V75D-002` | Tab Stabil & Indikator Aktif Non-Shifting | Mempertahankan tab stabil tanpa perubahan lebar/layout shift pada workspace padat (Chart, Financial, Portfolio, Pusat Akun, Konsol Admin) dengan aksen garis bawah `inset 0 -2px 0 var(--ac-brand)` dan fokus `:focus-visible` `2px solid var(--ac-brand)`. |
| `DS-V75D-003` | Navigasi Keyboard Global `tablist` & Modal `Escape` | `public/js/app.js` menambahkan handler keyboard terdelegasi pada seluruh `[role="tablist"]` (`ArrowRight`/`ArrowDown`, `ArrowLeft`/`ArrowUp`, `Home`, `End`) lengkap dengan restorasi fokus pasca-rerender, serta penutupan `Escape` untuk seluruh `.ac-modal-backdrop` sambil menjaga guard `isEditableElement` & `isComposing`. |
| `DS-V75D-004` | Keterbacaan Graf Insider & Kepadatan Label Edge | `intel-broker-insider.js` memperluas tinggi kanvas `.ac-cyto-box` (`460px..560px`), menaikkan `text-max-width: '185px'` agar nama legal emiten/lembaga terbungkus utuh, dan menyembunyikan label edge minor saat zoom `< 0.72` (`ins-zoom-quiet`) sambil menampilkannya saat zoom-in atau seleksi. |
| `DS-V75D-005` | Kelola Keuangan: Kolom Formula Utuh, Hapus Baris & Dirty State | `track-record-money.js` menata ulang lebar tabel formula agar 4 kolom (`Baris & Label`, `Formula/Input`, `Hasil`, `Hapus`) muat tanpa terpotong di `1440px`, menambah tombol hapus baris aman, dan penanda `Perubahan belum disimpan` (`#mmDirtyBadge`). |
| `DS-V75D-006` | Pusat Akun 0ms Tab Switch, Preferensi & Cache Konsol Admin | `account-subscription-notes.js` meng-cache payload akun (`accCache`) untuk menghilangkan flash loading antar 6 tab, memetakan profil risiko `CONSERVATIVE/MEDIUM/AGGRESSIVE` ke label bahasa Indonesia yang jelas, menata ulang layout 2 kolom Preferensi, menyinkronkan `ac_default_tf` ke `workstation-controller.js`, serta meng-cache overview Konsol Admin (`overviewCache`) + tombol `#admRefreshBtn`; `public/public-support.html` dibersihkan dari karakter `U+2014`. |
| `DS-V75F-001` | Isolasi `routeHost` per Generasi Navigasi SPA (`app.js`) | `renderCurrentRoute()` pada `public/js/app.js` memasang kontainer `div.ac-route-stage[data-route-gen]` terpisah untuk setiap pergantian rute sehingga modul async yang terlambat selesai tidak pernah menimpa DOM rute aktif. |
| `DS-V75F-002` | Penutupan Riset Pine Script V7.5-E/F & Porting Native JS (`DEFER`) | Berdasarkan evaluasi `nullarch/resin` (Apache-2.0, butuh `new Function`/adapter LWC), `Opus-Aether-AI/pine-transpiler`, `MeridianAlgo/Pine-A-Script`, serta uji `14` script produksi owner dan prototipe native JS (`0.0568 ms` vs `190.77 ms`), integrasi runtime Pine penuh tetap `DEFER` ke V8+ tanpa mengubah 32 indikator produksi V7.5. |
| `DS-V75FR2-001` | Pembersihan Lifecycle `routeHost`, `AbortController` Rute & Cache Chart | `public/js/app.js` membersihkan `activeRouteHost` dan membatalkan in-flight `fetch` rute via `routeAbortController` saat unmount; `workstation-controller.js` menambah guard `containerRef.isConnected`, membatasi `MAX_CANDLES_CACHE = 6`, dan membersihkan `indPatCache` saat `unmount()` (menurunkan detached `dom.nodes` 65.7% & `jsEventListeners` 56.1%). |
| `DS-V75FR2-002` | Restorasi Atomik Byte-for-Byte Rollback KSEI (`ksei-ownership-store.js`) | `rollbackOwnershipUpload` memvalidasi payload backup, mencadangkan `ownership_active.json` pra-rollback, dan memulihkan isi file backup secara atomik (`atomicWriteRaw`) agar SHA-256 serta isi kanonik identik 100% dengan backup. |
| `DS-V75FR3-001` | Atomisitas Penulisan, Pembersihan `.tmp` & Mutex Konkurensi KSEI/BEI | `atomicWriteRaw` membersihkan file `.tmp` di `finally` saat gagal rename/write; `normalizeOwnershipPayload` memvalidasi format `as_of` (`YYYY-MM-DD`) dan menolak entri kosong tanpa investor/free float; `saveUploadedOwnership` memulihkan backup bila penulisan metadata gagal; `api/admin/struktur-pasar/upload.js` menambahkan `withStoreLock` per `storeRoot`. |
