# DESIGN.md: Auto Cuan Phase 6 Ultimate Experience Specification

> **Status Dokumen:** Phase 6 Implementation Reference (Lanjutan dari [`DESIGN_ARCHIVE_FASE5.md`](file:///D:/AUTO_CUAN_V7_PLANNING/FASE_6_ULTIMATE_EXPERIENCE/DESIGN_ARCHIVE_FASE5.md), SHA-256 arsip `64f7a33b4c242866c83ce5fcab1efcc2c38af02b1942b17ba23195cd36975522`).
> **Warisan Keputusan:** Mempertahankan seluruh **318 keputusan kanonik (`DS-BRAND-001..DS-3RE-024`)** dari spesifikasi `Consolidated 3R-E Final Correction` ([`DESIGN_ARCHIVE_FASE5.md`](file:///D:/AUTO_CUAN_V7_PLANNING/FASE_6_ULTIMATE_EXPERIENCE/DESIGN_ARCHIVE_FASE5.md)), menambahkan **24 keputusan pembaruan Fase 6 (`DS-P6-001`..`DS-P6-024`)**, **7 keputusan Final Refinement (`DS-P6-025`..`DS-P6-031`)**, **7 keputusan Signature Motion & Acceptance (`DS-P6-032`..`DS-P6-038`)**, dan **9 keputusan Landing Creative Edition (`DS-P6-039`..`DS-P6-047`)** (Total: `365` keputusan kanonik).
> **Brand Publik:** Eksklusif **`Auto Cuan`** (tanpa tanda hubung `Auto-Cuan`, tanpa embel-embel `V7`).
> **Anti-Slop Design Read:** `Reading this as: institutional-grade Indonesian equity intelligence platform & interactive workstation for active BEI traders, in Signature Batik Tulis Living Broadsheet style, calibrated per surface (Landing E3/R3/M3, Public/Auth E2/R2/M2, Workspace E2/R1/M2, Chart Canvas E2/R1/M1).`

---

## 1. Two Landing Creative Directions & Architecture Selection

### Alternatif A (TERPILIH): "Batik Tulis Living Broadsheet & Interactive BEI Cockpit"
- **Konsep Utama:** Mengangkat karakter **Batik Tulis Ledger** ke level editorial interaktif generasi baru. Bukan latar putih/krem polos pasif, melainkan meja kerja surat kabar finansial berstruktur yang hidup saat pertama kali dibuka dan saat digulir.
- **Ciri Khas Auto Cuan (Bukan Template Fintech Generik):**
  - **Double-Rule Architectural Ink Animation:** Garis kembar `2px + 1px` khas Auto Cuan menggambar diri (`stroke-dashoffset` SVG/scaleX composited GPU) menyusuri bingkai hero.
  - **Living Interactive Cockpit (4 Real Modules Switcher di Atas/Tepat Bawah Lipatan):** Pengunjung dapat menguji secara nyata **Screener 3 Horizon** (dengan badge status jujur), **Chart Workstation Mini** (candlestick + MA20 + preview Zona Entry/SL/TP1), **Bandarmologi & Insider Preview** (paritas `D = ALL - Foreign`), serta **Kalkulator Risiko BEI**, langsung dengan klik mulus tanpa berpindah tab halaman.
  - **Scroll Storytelling Asimetris (`RHYTHM 3`):** Tidak ada dua seksi bersebelahan dengan struktur kartu kembar. Hero Split -> Interactive 8-Pillar Radial/Ledger Explorer -> Calculator Split -> Step Timeline horizontal ber-scroll reveal + CTA Final tenang.
  - **Motion Telemetry Budget:** Transform & opacity GPU + SVG `pathLength`, dibekukan otomatis di luar viewport oleh `IntersectionObserver` dan di `document.hidden`.

### Alternatif B (DITOLAK): "Obsidian Neon Sanctuary Dark-Only Showcase"
- **Konsep Utama:** Landing serba gelap (`#0B0E0D`) full-bleed dengan kartu kaca blur dan efek sorot aurora di belakang judul.
- **Alasan Penolakan (Anti-Slop & Brand Fit):** Terlalu dekat dengan estetika generik SaaS developer/kripto AI (`antislop-ui` warning), mengorbankan kehangatan *Limestone Archival Desk* (`#F4F3EE`) yang membedakan Auto Cuan dari kompetitor, serta menambah risiko kontras dan pemborosan GPU blur (`R-10`, `R-20`).

| Kriteria Evaluasi | Alternatif A (Living Broadsheet) | Alternatif B (Obsidian Neon) |
|---|---|---|
| Ciri khas Auto Cuan (swap-logo test) | Kuat (Limestone/Jade, double-rule ledger, BEI cockpit) | Rendah (mirip banyak landing dark SaaS generik) |
| Daya pikat pembukaan & interaktivitas | Tinggi (demo 4 modul nyata + ink-draw hero) | Sedang (dominan dekorasi cahaya) |
| Efisiensi CPU/RAM & Skor Lighthouse | Optimal (GPU transform + SVG ringan, 0 blur berat) | Lebih berat (layer backdrop-filter bertumpuk) |
| Paritas tema Terang & Gelap | Penuh (`ac_theme` light default + obsidian dark) | Bias ke dark-only |

---

## 2. Motion Philosophy & Dials Per Permukaan (`DS-P6-003`..`DS-P6-008`)

| Permukaan | Liveliness Dial | Aturan Gerak & Waktu | Guardrail Sumber Daya & Aksesibilitas |
|---|---|---|---|
| **Landing (`/`)** | `ENERGY 3 / RHYTHM 3 / MOTION 3` | Cinematic staggered hero entrance (360ms decel), Batik rule draw SVG (550ms), scroll-triggered storytelling (`IntersectionObserver`), interactive module morphing, lightweight NumberFlow pada hasil Kalkulator Lot | **Pause otomatis** di luar viewport & `document.hidden`; dilarang menggerakkan harga saham palsu/acak; dilarang scroll hijacking |
| **Auth & Public Legal (`/masuk`, `/daftar`, `/reset-password`, `/bantuan-publik`, `/ketentuan`, `/methodology.html`, `/trust.html`, `/maintenance.html`, `/404.html`, `/register.html`)** | `ENERGY 2 / RHYTHM 2 / MOTION 2` | Sliding pill tab indicator (`200ms cubic-bezier(0.22,1,0.36,1)`), cross-fade panel (`190ms`), smooth height envelope, sticky TOC active pill scroll-spy pada dokumen hukum panjang, subtle tactile button press (`translate3d(0,1px,0)`) | Sinkron `ac_theme` pre-paint tanpa FOUC; link `Ketentuan` dari `/daftar` membuka tab aman atau menjaga draft form via `sessionStorage` |
| **Workspace Shell (`21` Rute `/app`)** | `ENERGY 2 / RHYTHM 1 / MOTION 2` | GPU route reveal (`210ms`), animated sidebar active indicator, modal/drawer/popover choreography, smooth filter/subtab transitions, shimmer skeleton loader pada muatan lambat (>120ms) seperti Insider & Konsol Admin | `contain: layout style`, **zero motion** pada baris tabel massal (`tr`), pembersihan timer & `ResizeObserver` saat `unmount` |
| **Chart Workstation (`/chart` & `#analisis-saham`)** | `ENERGY 2 / RHYTHM 1 / MOTION 1` (Kanvas) | **`animation: none !important` di atas `<canvas>`**, umpan balik instan (`90-140ms`) di toolbar, modal Indikator, drawer, fullscreen transition, pane resize | **0 lag** saat pan/zoom/tick switch, `AbortController` batalkan response basi, cleanup total instance `createChart()` saat keluar rute |

---

## 3. Arsitektur Tema Tunggal & Redesign Halaman Publik (`DS-P6-009`..`DS-P6-014`)
1. **Satu Kunci Tema Kanonik (`ac_theme`):** Seluruh halaman (`/`, `/masuk`, `/daftar`, `/ketentuan`, `/methodology.html`, `/trust.html`, `/bantuan-publik`, `/maintenance.html`, `/404.html`, `/register.html`, `/app`) wajib membaca `/js/theme-boot.js` (memigrasikan nilai lama `localStorage.autocuan_theme` -> `localStorage.ac_theme` secara otomatis sebelum render pertama agar **0 flash tema salah / 0 mismatch antarhalaman**).
2. **Penghapusan Brand Warisan `Auto-Cuan`:** Semua title bar, header, footer, dan teks hukum pada halaman publik menyeragamkan penulisan **`Auto Cuan`** sesuai `DS-BRAND-001` (tanpa mengubah versi persetujuan hukum `v1` maupun ketentuan transaksi/kontrak bisnis!).
3. **Redesign Penuh `public/ketentuan.html` (`Ketentuan dan Batasan Risiko`):** Memakai `/css/tokens.css`, `/css/motion.css`, `/css/public-pages.css` (route-scoped), header & tombol tema identik dengan Landing, sidebar Daftar Isi sticky desktop / bar pill responsif mobile dengan **active-section scroll-spy indicator** (`Ketentuan Layanan`, `Batasan Risiko`, `Disclaimer`), tombol kembali pintar, serta mekanisme **`tab aman / draft guard`** agar form `/daftar` tidak kehilangan input pengguna.
4. **Penyelarasan `methodology.html`, `trust.html`, `maintenance.html`, `404.html`, `register.html`:** Menghapus CSS inline dark-only & grid latar AI, menambahkan toggle Light/Dark mode kanonik yang tersinkron (`ac_theme`), membersihkan seluruh `U+2014` em-dash dan karakter panah dekoratif, serta memberi navigasi jelas ke `/`, `/masuk`, `/daftar`, `/ketentuan`, dan `/bantuan-publik`.

---

## 4. Chart Workstation Perfection Spec (`DS-P6-015`..`DS-P6-021`)
1. **Bersihkan Kebocoran Jargon Pengembang:** Hapus lencana internal **`EXISTING_PARITY`**, **`PROPOSED`**, dan string teknis mentah dari **Indicator & Pattern Manager**. Ganti dengan label status manusiawi bahasa Indonesia: `"Tersedia"` (aktif), `"Eksperimental"` (opsional), atau `"Menunggu Feed"` (khusus item yang belum aktif seperti Partisipasi Asing bila feed absen).
2. **Kebersihan Plot Utama & Sumbu Harga:** Batasi tabrakan label sumbu kanan, deduplikasi pill pada `Buku Besar Pola` apabila pola sejenis berulang pada rentang berdekatan, jaga rasio plot utama tetap dominan (`>= 52%` tinggi di mode default), serta rapikan tooltip alat gambar (menampilkan nama tool aktif + status Magnet OHLC pada bar kontrol).
3. **Paritas Penuh Indikator, Drawing Tools, Pattern & Replay:** Audit matematika setiap indikator aktif (0 `NaN`/`Infinity`, warm-up memadai), verifikasi edit/move/delete/undo/redo/lock/hide/persistence `localStorage` v2 pada alat gambar saat pan/zoom/ganti TF/theme/fullscreen, serta konsistensi Trading Plan di Landing, Dashboard, Screener, Chart, Catatan Admin, dan Track Record.
4. **Ergonomi Tutup Panel & Layar Penuh:** Tombol tutup panel samping sejajar konsisten, mode Layar Penuh memanfaatkan viewport optimal tanpa memotong kontrol TF/Drawing, dan keluar fullscreen mengembalikan layout persis semula.

---

## 5. Daftar Keputusan Baru Fase 6 (`DS-P6-001`..`DS-P6-024`)

| ID | Area | Ringkasan Aturan Fase 6 |
|---|---|---|
| `DS-P6-001` | Creative Direction | Mengadopsi **Batik Tulis Living Broadsheet & Interactive Cockpit** (`ENERGY 3/RHYTHM 3/MOTION 3` di Landing). |
| `DS-P6-002` | Anti-Slop Clean Brand | Seluruh publikasi HTML/UI menyeragamkan **`Auto Cuan`** (`0` `Auto-Cuan`, `0` `"V7"`, `0` `U+2014`). |
| `DS-P6-003` | Signature Ink Motion | Elemen hero garis kembar Batik Ledger dan jalur kurva memakai GPU `transform`/`stroke-dashoffset` composited. |
| `DS-P6-004` | Interactive Demo 4-Tab | Landing menyediakan demo nyata interaktif 4 kapabilitas (`Screener 3 Horizon`, `Chart Konteks + Plan`, `Bandarmologi & Insider`, `Napas Sektor & Si Mata`). |
| `DS-P6-005` | Scroll Storytelling | Bagian Landing bervariasi asimetris (`Hero -> Telemetry Strip -> 4-Module Showcase -> 8 Pilar Explorer -> Kalkulator Lot -> Alur 3 Langkah`). |
| `DS-P6-006` | Honest Live Boundary | Landing tidak memalsukan ticker real-time acak atau win rate; seluruh angka memakai data EOD terverifikasi + disclosure timestamp. |
| `DS-P6-007` | Resource Lifecycle | Dekorasi/parallax berhenti saat keluar viewport (`IntersectionObserver`) dan saat `document.hidden`; nol `rAF` idle loop tak terbatas. |
| `DS-P6-008` | Accessibility & Pause Motion | Mendukung `@media (prefers-reduced-motion: reduce)` secara penuh plus tombol/preferensi pause dekorasi bila diperlukan (`R-19`, `R-39`). |
| `DS-P6-009` | Unified Pre-Paint Theme Boot | `/js/theme-boot.js` seragam memuat `ac_theme` (dengan migrasi otomatis `autocuan_theme`) di seluruh halaman sebelum paint -> `0` FOUC. |
| `DS-P6-010` | Ketentuan & Risiko Redesign | `public/ketentuan.html` memakai design system kanonik (`tokens.css` + `public-pages.css`), TOC sticky + scroll-spy active bar, `ac_theme` toggle. |
| `DS-P6-011` | Form Draft Preservation | Tautan `/ketentuan` pada form `/daftar` dibuka aman (`target="_blank" rel="noopener"` + cache draf non-sensitif sementara di `sessionStorage` opsional) agar input form tidak hilang. |
| `DS-P6-012` | Methodology & Trust Parity | `methodology.html` & `trust.html` ditingkatkan mendukung tema Light/Dark terpadu, bebas grid latar AI, bebas `U+2014` & panah emoji. |
| `DS-P6-013` | Maintenance, 404 & Register Parity | `maintenance.html`, `404.html`, & `register.html` bermigrasi penuh ke token `Limestone / Obsidian`, bebas tanggal statis usang & bebas gradien neon biru-cyan. |
| `DS-P6-014` | Workspace Slow-Load Skeleton | Rute lambat seperti `#insider` & `#admin-console` menampilkan skeleton shimmer terstruktur saat memuat (`> 120ms`), menghilangkan layar teks tunggal kosong. |
| `DS-P6-015` | Session Badge Fallback Fix | `#sessionUserBadge` membaca `(user.username || user.name || 'Anggota') + ' · ' + role` sehingga tidak pernah merender literal `undefined`. |
| `DS-P6-016` | Indicator Manager Scrub | Menghilangkan badge developer `EXISTING_PARITY` / `PROPOSED` dari UI Indicator Manager dan menggantinya dengan label bisnis bersih. |
| `DS-P6-017` | Screener Table Column Fit | Merapikan proporsi lebar tabel & Inspector Screener 1440px agar kolom `R:R` dan badge `ACTIVE` tidak terpotong di sisi kanan. |
| `DS-P6-018` | Chart Axis & Marker Clutter Control | Mengurangi penumpukan tag sumbu kanan & deduplikasi marker pola tumpang-tindih agar plot utama candlestick lega terbaca. |
| `DS-P6-019` | Drawing Tool Ergonomics | Toolbar alat gambar menampilkan indikator alat aktif + ringkasan koordinat/aksi (Edit/Hapus/Undo/Redo/Lock/Hide/Clear) tanpa tebakan. |
| `DS-P6-020` | Chart MTF Race & Memory Guard | `AbortController` + monotonic `requestGen` divalidasi stres switch ticker/TF cepat + audit heap & jumlah listener/canvas = konstan (`0` kebocoran). |
| `DS-P6-021` | Panel Toggle & Fullscreen Alignment | Tombol `Tutup Panel` & kontrol fullscreen Chart konsisten di atas dan mempertahankan ticker/TF/indicator/drawings state saat keluar masuk. |
| `DS-P6-022` | Auth Form & Tab Motion Polish | Pindah tab Masuk/Daftar/Reset/Telegram memakai sliding active indicator dan penyesuaian tinggi halus tanpa layout shift besar. |
| `DS-P6-023` | Interactive Control Audit Standard | Setiap tombol/tab/modal/filter/form lintas 21 menu + halaman publik tercatat di `GLOBAL_INTERACTION_INVENTORY.csv` dan diverifikasi fungsi nyatanya. |
| `DS-P6-024` | Performance & Anti-Slop Hard Gate | Lighthouse Landing ditargetkan >= 90, `CLS <= 0.1`, Chrome `0` console error, `0` horizontal overflow (`320..1920px`), `0` `axe-core` critical/serious, `0` `U+2014`. |
| `DS-P6-025` | Explicit Back-to-Landing Navigation | Seluruh halaman publik, autentikasi, legal, error, dan gate tak-terautentikasi menyediakan tautan eksplisit `← Kembali ke Beranda` ke `/` secara ergonomis tanpa duplikasi tombol. |
| `DS-P6-026` | Private Repository Exposure Boundary | Nol tautan, URL mentah, badge CodeQL/branch-protection, atau nama repositori GitHub pribadi pada aset publik maupun metadata runtime web. |
| `DS-P6-027` | First-Party Security Disclosure | `public/.well-known/security.txt` dan `/trust` memakai kanal resmi pihak pertama `https://autocuan.web.id/bantuan-publik` tanpa alamat email rekaan. |
| `DS-P6-028` | Runtime GitHub Independence | `lib/webhook-alert-engine.js` memakai opsi override `avatarUrl` / env `DISCORD_AVATAR_URL` / fallback `https://autocuan.web.id/favicon.ico` (bukan `raw.githubusercontent.com`). |
| `DS-P6-029` | Legacy Route & Preview V7 Unification | Seluruh rute publik (`/`, `/landing`, `/index.html`, `/preview/landing`) dan rute workspace/legacy (`/app`, `/chart`, `/dashboard`, `/screener`, `/analisis-saham`, `/watchlist`, `/portfolio`, `/bandarmologi`, `/pattern-radar`, `/admin`, `/admin-console`) melayani shell V7 (`landing.html` / `app.html`), dengan preservasi ticker/timeframe/tab/deep-link dan penonaktifan preview di mode produksi. |
| `DS-P6-030` | Landing & Direct URL Auth Gate | CTA "Buka Chart Workstation Penuh" dan seluruh tautan fitur privat memeriksa sesi aktif secara nyata; tamu diarahkan ke `/masuk?next=...` (dengan tab `Daftar`), akun pending diarahkan ke status verifikasi Telegram/persetujuan, dan sesi sah langsung membuka tujuan awal pasca-login melalui allowlist URL internal aman. |
| `DS-P6-031` | Root DESIGN.md Synchronization | Root `D:\auto-cuan-4ra\DESIGN.md` disinkronkan penuh dengan spesifikasi V7 kanonik Fase 6 + Refinement (dokumen pre-V7 v1.1 diarsipkan aman di `docs/archive/DESIGN_PRE_V7_v1.1.md`). |
| `DS-P6-032` | Unified Motion Design Tokens | Seluruh permukaan berbagi token kanonik di `public/css/tokens.css`: `--ac-ease-out` (`cubic-bezier(0.22, 1, 0.36, 1)`), `--ac-ease-std`, `--ac-ease-spring`, `--ac-dur-micro` (`150ms`), `--ac-dur-comp` (`240ms`), `--ac-dur-overlay` (`280ms`), `--ac-dur-route` (`320ms`), `--ac-dur-hero` (`560ms`), dan `--ac-stagger-step` (`48ms`). |
| `DS-P6-033` | Landing Hero Signature Choreography | `.lp-hero-seq` melakukan reveal bertahap (`kicker -> h1 + ink underline scaleX -> lead -> CTAs -> desk`), disertai garis SVG Batik contour (`stroke-dashoffset`) & parallax ringan (`IntersectionObserver` + `document.hidden` pause), dengan opacity pembuka `>= 0.25` dan `scrollW === innerW` pada `320..1920px`. |
| `DS-P6-034` | Distinct Scroll Storytelling Modes | Seksi Landing membedakan ritme gulir via `[data-reveal="stagger-grid"]` (`55ms` grid), `[data-reveal="split-desk"]` (dual-card konvergensi terklip `overflow-x: clip` pada desktop & vertikal pada `<= 1024px`), dan `[data-reveal="timeline-steps"]` (`stroke-dashoffset` konektor antar-langkah) + top scroll progress bar `#lpScrollProgress`. |
| `DS-P6-035` | Global Lifecycle & DOM Re-render Motion Hook | `/js/motion-controller.js` dimuat di Landing dan Workspace; `ACMotion.observeWorkspaceInteractions()` menjaga kelangsungan animasi pada perpindahan sub-tab, filter, accordion, Admin Console 11 tab, modal/drawer, tanpa merender ulang `<canvas>` atau menstagger baris tabel massal (`tr`). |
| `DS-P6-036` | Chart Atomic Swap Without Flash | `WorkstationController.redrawAll()` menahan tampilan kanvas saat `fetchMarketPayload` berjalan (indikator muat `.is-loading`) sebelum memanggil `destroyCharts()`, menjaga kanvas plot tetap `animation: none` sambil menganimasikan kartu inspector dan collapse panel samping secara mulus. |
| `DS-P6-037` | Safe Auth Next-URL Deep-Link Allowlist | `sanitizeSafeNextUrl` pada `public/js/auth-public.js` mengizinkan `/analisis-saham` dan `/analisis` (dengan `ticker`, `tf`, `tab`) serta menolak protokol/host eksternal, karakter kontrol/CRLF, maupun prefix bypass `@`/`\\`. |
| `DS-P6-038` | Indicator Missing-Bar NaN Isolation | `indicators-engine.js` melindungi `ema()`, `rsi()`, `atr()`, dan `bandarLpm()` terhadap bar kosong/`NaN`/`Infinity` serta menyelaraskan skema fallback non-aktif tanpa mengubah rumus investasi atau aturan warmup. |

---

## 6. Design Critique Mendalam (Jawaban Eksplisit Atas 10 Pertanyaan Wajib)
1. **Apa yang membuat Auto Cuan berbeda?** Perpaduan unik palet archival *Limestone/Obsidian* (`#F4F3EE` / `#101413`) + Forest Jade (`#0E6650`/`#3DC79B`) dengan garis editorial kembar Batik Ledger, fokus khusus pasar BEI (fraksi tick reguler/FCA, broksum `D = ALL - Foreign`, KSEI kepemilikan, konglomerasi lokal), dan kokpit analitik interaktif penuh tanpa iklan/pom-pom sinyal.
2. **Mengapa desain ini lebih baik dari Fase 5?** Fase 5 masih memiliki Landing yang terasa statis, 5 halaman publik/hukum yang tertinggal di CSS legacy + kunci tema `autocuan_theme` yang terpecah, jargon `EXISTING_PARITY` di Chart Indicator Manager, serta badge `undefined` / potongan kolom tabel pada kondisi tertentu. Fase 6 menyatukan seluruh halaman dalam satu sistem desain, menghadirkan Landing interaktif hidup, dan menuntaskan UX Chart serta konsistensi motion global.
3. **Apakah desain terlihat generik?** Tidak. Kami menolak struktur bento seragam, gradasi biru-ungu AI, ikon sparkle/robot, statistik palsu, maupun grid latar neon.
4. **Apakah motion memiliki tujuan?** Ya: membimbing pembacaan alur dari nilai proposisi -> bukti data nyata -> panduan penggunaan (Landing), memperjelas perpindahan state (Auth sliding pill & Workspace route/drawer reveals), dan mematikan motion di atas kanvas Chart/tabel besar agar ketelitian baca tidak terganggu.
5. **Apakah pengguna mudah memahami produk?** Ya: demonstrasi 4 modul langsung di Landing memperlihatkan isi nyata produk (Screener 3 Horizon, Chart + Rencana Trading, Sektor/Bandar, Kalkulator Lot) dalam 10 detik pertama tanpa harus mendaftar dahulu.
6. **Apakah Chart tetap ergonomis?** Ya: `animation: none` pada `<canvas>`, pembatasan sub-pane default, pengurangan tumpang-tindih label sumbu kanan, Tooltip Drawing Tools, serta penghapusan badge dev `EXISTING_PARITY`.
7. **Apakah mobile tetap nyaman?** Ya: seluruh grid desktop meruntuhkan kolom bersih pada `<= 768px`, navigasi Legal & Landing memakai drawer/pill horizontal tanpa overflow (`320..1920px`), target tap >= 44px, dan font input 16px mencegah auto-zoom iOS.
8. **Apakah penggunaan CPU/RAM realistis?** Ya: nol WebGL 3D background/video berat, `IntersectionObserver` pause animasi offscreen, pembersihan `ResizeObserver` & `Chart.remove()` saat pindah rute, dan uji stres navigasi berulang mengawasi kestabilan heap.
9. **Apakah ada risiko regresi fungsi?** Seluruh logika skoring server, fraksi BEI, RBAC 6 tier, autentikasi, kontrak `localStorage` persetujuan Ketentuan v1, dan 220 perubahan Fase 1-5 dijaga penuh dan diverifikasi ulang oleh 15+ suite V7 dan regresi penuh.
10. **Apakah seluruh referensi digunakan dengan tepat?** Ya: `antislop` (6 skills) menyaring seluruh prose/UI/a11y; `trawangan-main` (`DESIGN.md` & ADR-0004/0029) menginspirasi tata ruang chart dock zero-clutter, kontras tema terang/gelap adaptif, serta disiplin non-overlapping pane; pola motion & aksesibilitas dari katalog (#17 Emil Kowalski, #55 Floating UI, #56 Focus Trap, #61 Lightweight Charts Apache 2.0 + NOTICE, #66 ECharts, #81 Cytoscape) diadaptasi tanpa memasukkan bloat runtime berbayar/GPL.

---

## 7. Motion Design Specification (`DS-P6-032`..`DS-P6-038`)

| Aspek | Kontrak Kanonik Teruji |
|---|---|
| **Token Timing & Easing** | `--ac-ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ac-ease-std: cubic-bezier(0.2, 0.8, 0.2, 1)`, `--ac-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)`; durasi `--ac-dur-micro` (`150ms`), `--ac-dur-comp` (`240ms`), `--ac-dur-overlay` (`280ms`), `--ac-dur-route` (`320ms`), `--ac-dur-hero` (`560ms`), `--ac-stagger-step` (`48ms`). |
| **Koreografi Hero & Landing** | Headline & subcopy (`0ms` initial paint, `opacity >= 0.25` fallback), Batik underline ink-draw (`280ms..900ms`), Desk Showcase tab indicator spring transition (`240ms`), SVG EMA draw (`stroke-dashoffset`), candle rise, staggered screener rows, dan 3 scroll-storytelling mode (`stagger-grid`, `split-desk`, `timeline-steps`). |
| **Workspace Route & Interruption Policy** | `ACMotion.onRouteEnter()` + `observeWorkspaceInteractions()` memakai transisi GPU-composited (`opacity`, `transform: translate3d`); pembaruan berulang mengganti state kelas secara idempoten (tanpa penumpukan animasi) dan membebaskan listener ketika sub-view berganti. |
| **Hierarchy & Static Boundaries** | Permukaan tinggi (Hero/Auth tabs/Modals/Drawers/Sub-tabs) beranimasi terarah; `<canvas>` Chart Workstation, baris tabel padat (`tr`), dan angka keuangan langsung dilarang beranimasi acak (`animation: none` pada plot). |
| **Reduced-Motion & CPU/Memory Budget** | `@media (prefers-reduced-motion: reduce)` dan toggle pause menonaktifkan seluruh keyframe/transisi dekoratif sekaligus menampakkan `stroke-dashoffset: 0` & `opacity: 1`; `IntersectionObserver` + `document.hidden` menghentikan animasi di luar layar; zero idle `rAF` loop saat diam. |

---

## 8. Landing Creative Edition: Living Batik Observatory & Cinematic Cockpit (`DS-P6-039`..`DS-P6-051`)

| ID | Area | Keputusan Terbarukan Landing |
|---|---|---|
| `DS-P6-039` | Cinematic Two-Tier 3-Layer Hero Stage | Menggantikan Hero 2-kolom datar dengan tajuk Editorial Masked Typography (`clip-path` + SVG Kawung Seal) yang memayungi **3 lapis kokpit nyata interaktif secara bersamaan** (Center Chart Canvas SVG + Left Screener 3 Horizon Satellite + Right Sector & Lot Satellite). |
| `DS-P6-040` | Sticky 5-Chapter Product Observatory | Menambahkan seksi *scrollytelling* menempel (desktop >= 960px) & deck ber-tab (mobile <= 959px) guna mengenalkan 14 kapabilitas Auto Cuan (`Screener Top 20->Top 5`, `Chart 6 TF & 32 Indikator`, `Bandarmologi D=ALL-Foreign & KSEI`, `Financial TTM & Strategy Lab kausal`, `Kalkulator Lot & Si Mata`) dengan visual diagram SVG dinamis + label jujur status feed. |
| `DS-P6-041` | Interactive 8-Pillar Batik SVG Compass | Menggantikan kisi kotak 4x2 seragam (`antislop R-14`) menjadi kompas oktagon SVG Batik Tulis yang memutar jarum & menyorot indeks 8 pilar secara interaktif. |
| `DS-P6-042` | Desktop Pointer Perspective Depth | Lapisan Stage Hero merespons pointer secara halus (`<= 2.5 deg` rotate + `translate3d` GPU-composited) hanya pada perangkat fine-pointer tanpa mengaburkan teks CTA (`R-25`), berhenti otomatis saat touch, scroll keluar viewport, atau `ac-motion-paused`. |
| `DS-P6-043` | Kinetic Capability Ribbon | Pita kapabilitas horizontal beranimasi pelan sebagai pemisah ritme antar-seksi, terhenti otomatis saat `hover`/`focus-within`/`ac-motion-paused`/`prefers-reduced-motion`, tanpa angka atau testimoni rekaan. |
| `DS-P6-044` | Asymmetric Verification Launchpad | Menggantikan pola "3 kartu langkah seragam" (`antislop R-05`) dengan gerbang ajakan terstruktur: pratinjau Telegram OTP dua gerbang + panel ajakan konversi kontras tinggi menuju `/daftar` & `/masuk`. |
| `DS-P6-045` | Calculator R:R Proportion Strip | Memperkaya `#lpCalcOutputCard` dengan bilah visual proporsi Risiko (SL) vs Imbal Hasil (TP1) pasca-biaya & tick BEI yang berubah seketika selaras `ACSizing`. |
| `DS-P6-046` | Dual-Theme Cinematic Calibration | Menyetel palet Stage *Limestone/Obsidian + Forest Jade + Burnished Gold* (`DS-BRAND-001`) supaya kontras AA (`>= 4.5:1`) terjaga pada light dan dark mode. |
| `DS-P6-047` | Bundle Motion-Mini WAAPI (`8.6 KB`) | Mengaktifkan `/vendor/motion-mini.min.js` (MIT lokal teraudit) bersama WAAPI & CSS Keyframes pada Landing dengan nol CDN eksternal. |

| `DS-P6-048` | Masked Headline Reveal & Orthogonal Satellites | Membungkus tiap baris headline hero (`lp-h1-line` / `lp-mask-inner`) dengan *overflow mask reveal* bertahap (`40ms`, `150ms`), sementara satelit kiri dan kanan meluncur lateral ke kokpit pusat (`lpSatLeftIn` / `lpSatRightIn`). |
| `DS-P6-049` | Living SVG Flow Conduits & Multi-Depth Parallax | Menambahkan jalur aliran Batik bercahaya (`lpHeroFlowJade` / `lpHeroFlowGold`), paket data SMIL `<animateMotion>` yang ikut berhenti pada `pauseAnimations()`, *counter-rotating* berlian Kawung, denyut `.lp-sat-beacon-ring`, serta paralaks berlapis kursor & scroll. |
| `DS-P6-050` | Scroll-Linked Observatory Spine & Compass Beam | Menambahkan rel progres vertikal `#lpObsRailFill` tersinkron scroll (`--obs-rail-p`), animasi arus SVG di 5 bab observatorium, sorot sektor berputar pada jarum kompas 8 Pilar (`lp-cmp-beam` + `lp-cmp-hub-pulse`), dan *stagger* daftar indeks. |
| `DS-P6-051` | Smooth Theme Calibration & Surface Scrim Safety | Transisi halus `html.lp-theme-switching` (`280ms`), dorongan ikon chevron tombol CTA, pelindung latar tombol ghost (`color-mix 88%`), serta `scroll-margin-top: 76px` & peredaman backdrop mobile `<768px` (`opacity: 0.32`). |
