# V7_MOTION_SPECIFICATION.md — Sistem Motion Terpadu, Token, Koreografi & Batas Performa Auto Cuan V7

> Dokumen ini mencatat spesifikasi motion aktual yang berjalan pada `public/css/tokens.css`, `public/css/motion.css`, `public/js/motion-controller.js`, `public/vendor/motion-mini.min.js`, dan `public/js/landing.js` (`DS-MOT-001..006`, `DS-P6-003..008`, `DS-P6-032..051`).

---

## 1. Philosophy & Liveliness Dials Per Permukaan

Prinsip inti (#17 Emil Kowalski, #45 Motion, #31 Reduced-Motion Discipline): **hanya menganimasikan properti compositor GPU (`opacity`, `transform: translate3d/scale/rotate`, serta SVG `stroke-dashoffset` / SMIL terklip)**, nol animasi layout (`width`/`height`/`top`/`left`), nol animasi ticker palsu, dan nol keyframe di atas `<canvas>` chart atau baris tabel massal.

| Permukaan | Dial | Tujuan Gerak | Batas Keras & Guardrail |
|---|---|---|---|
| **Landing (`/`)** | `ENERGY 3 / RHYTHM 3 / MOTION 3` | Kesan editorial living cockpit dalam 3 detik pertama, membimbing alur membaca dari Hero Stage 3-lapis -> Ribbon -> 5-Chapter Observatory -> 8-Pillar Batik Compass -> Kalkulator Lot. | Jeda otomatis offscreen (`IntersectionObserver`), tab tersembunyi (`document.hidden`), `#lpMotionToggle` (`ac_motion_paused`), & `@media (prefers-reduced-motion: reduce)`. Zero scroll-hijack. |
| **Auth & Public Legal (`/masuk`, `/daftar`, `/ketentuan`, `/methodology.html`, `/trust.html`, `/bantuan-publik`)** | `ENERGY 2 / RHYTHM 2 / MOTION 2` | Kejelasan transisi tab Masuk/Daftar/Reset, batik rule draw (`acPubRuleIn`), scroll-spy TOC pada Ketentuan, tactile feedback tombol. | `0` FOUC via `theme-boot.js` (`ac_theme`); form input >= `16px` mobile; tombol hover terkalibrasi tanpa menggeser layout. |
| **Authenticated App Shell (`21` Rute `/app`)** | `ENERGY 2 / RHYTHM 1 / MOTION 2` | Orientasi perubahan rute (`acRouteReveal`), transisi sub-tab/panel dinamis (`acSubpanelReveal`), modal/drawer (`acModalEnter`, `acDrawerSlide`, `acSheetSlideUp`), serta shimmer skeleton bila muatan `> 115ms`. | `contain: layout style`; zero stagger pada ribuan `<tr>`; mutasi cepat membatalkan skeleton timer via `MutationObserver`. |
| **Chart Workstation (`/chart` & `#analisis-saham`)** | `ENERGY 2 / RHYTHM 1 / MOTION 1` | Ketelitian penuh untuk pembacaan harga & level eksekusi tanpa gangguan gerak. | **`animation: none !important` pada `<canvas>`**, atomic swap `.is-loading` mencegah flash putih saat ganti saham/TF, cleanup instance & `ResizeObserver` saat keluar rute. |

---

## 2. Token Kanonik Motion (`public/css/tokens.css` & `public/css/motion.css`)

Nilai berikut disalin persis dari `public/css/tokens.css` baris `104-118` & `public/css/motion.css` baris `2-9`:

| Token CSS | Nilai Terverifikasi | Penggunaan Kanonik |
|---|---|---|
| `--ac-ease-out` / `--ease-editorial` | `cubic-bezier(0.22, 1, 0.36, 1)` | Deceleration utama route enter, hero masked headline, drawer, dan observatory panel morph. |
| `--ac-ease-std` | `cubic-bezier(0.2, 0, 0, 1)` | Transisi UI standar (hover, border focus, switching tab). |
| `--ac-ease-spring` | `cubic-bezier(0.16, 1.12, 0.3, 1)` | Popover (`acPopoverEnter`), modal dialog (`acModalEnter`), dan overshoot halus kompas. |
| `--ac-dur-micro` / `--dur-fast` / `--ac-dur-fast` | `150ms` / `160ms` / `155ms` | Micro-interaction, tactile press (`scale(0.985)`), tab pill transition. |
| `--ac-dur-comp` / `--dur-norm` / `--ac-dur-med` | `240ms` | Sub-panel enter, theme transition, mobile bottom sheet slide-up. |
| `--ac-dur-overlay` / `--dur-drawer` | `280ms` | Slide-over Screener/Admin drawer, modal backdrop fades. |
| `--ac-dur-route` / `--ac-dur-enter` | `280ms` *(ditingkatkan dari draft `320ms` agar lebih sigap)* | Route entrance `.ac-route-enter` via `ACMotion.onRouteEnter()`. |
| `--ac-dur-hero` | `680ms` *(dikalibrasi dari `560ms` untuk masked headline & flow conduit)* | Koreografi masuk Hero Landing & Batik ink-draw stroke. |
| `--ac-stagger-step` | `58ms` *(dikalibrasi dari `48ms` untuk ritme baca editorial)* | Jedah antar-elemen berurutan (`stagger-grid`, chapter list). |

---

## 3. Arsitektur Runtime: `ACMotion` & `MotionMini`

1. **`public/vendor/motion-mini.min.js` (`motion@14.14.0`, MIT, `8.588` bytes lokal):**
   - Dimuat lokal pada `public/landing.html` (L684) dan `public/app.html` (L174) dengan 0 panggilan CDN eksternal.
   - Menggunakan Web Animations API (WAAPI) hardware-accelerated (`MotionMini.animate(...)`) pada perubahan bab 5-Chapter Observatory & pergerakan elemen stage, dengan pembatalan otomatis bila pengguna mengklik cepat antar-bab.
2. **`public/js/motion-controller.js` (`window.ACMotion`):**
   - **Lifecycle Pause Global:** Mendengarkan `visibilitychange` (toggle class `.ac-tab-hidden` pada `<html>`), memeriksa `prefers-reduced-motion`, membaca `localStorage.ac_motion_paused` + tombol `#lpMotionToggle` / `#appMotionToggle` via `bindPauseButton()`.
   - **Slow-Route Skeleton Anti-Race (`showRouteSkeleton`):** Memasang timer `115ms` sebelum menampilkan skeleton shimmer, dilengkapi `MutationObserver` yang langsung membatalkan timer jika render nyata selesai lebih cepat (<115ms) atau `data-render-ready="true"` sudah aktif.
   - **Global Sub-Panel Observer (`observeWorkspaceInteractions()`):** Memastikan perpindahan sub-tab di **Admin Console (11 tab)**, Portfolio (7 tab), Pusat Akun (6 tab), Insider (4 tab), dan accordion memicu `.ac-subpanel-enter` tanpa merender ulang `<canvas>`.

---

## 4. Koreografi Khusus Landing Creative Edition (`DS-P6-033..034`, `DS-P6-039..051`)

1. **Masked Headline & Orthogonal Satellites (`DS-P6-048`):** Baris H1 dibungkus `.lp-h1-line` / `.lp-mask-inner` (`lpMaskRise`, delay `40ms` & `150ms`), sementara satelit kiri & kanan meluncur masuk secara ortogonal (`lpSatLeftIn` / `lpSatRightIn`) menuju kokpit tengah. Fallback menjamin `opacity >= 0.25` pra-render agar konten teks tidak pernah tersembunyi permanen jika script terlambat.
2. **Living SVG Conduits & SMIL `syncSvgAnimations()` (`DS-P6-049`):** Aliran Batik bercahaya (`lpHeroFlowJade`, `lpHeroFlowGold`), *counter-rotating* berlian Kawung, `.lp-sat-beacon-ring`, serta dua paket `<animateMotion>` disinkronkan oleh `syncSvgAnimations()` di `public/js/landing.js` yang memanggil `svg.pauseAnimations()` saat offscreen, `document.hidden`, `ac-motion-paused`, atau `prefers-reduced-motion`.
3. **Tiga Mode Scroll Storytelling (`DS-P6-034`, `DS-P6-050`):**
   - Top progress bar `#lpScrollProgress`.
   - `Sticky 5-Chapter Product Observatory` dengan rel progres vertikal tersinkron scroll (`#lpObsRailFill`, CSS var `--obs-rail-p`).
   - `Interactive 8-Pillar Batik Compass` dengan berkas sektor berputar (`.lp-cmp-beam`), denyut hub tengah (`.lp-cmp-hub-pulse`), & stagger 8 baris indeks.
4. **Ghost Button Surface Shield & Desktop Parallax Guard (`DS-P6-042`, `DS-P6-051`):** Parallax desktop dibatasi `<= 2.5 deg` dan aktif hanya pada fine-pointer di dalam viewport; tombol ghost dilindungi `color-mix(in srgb, var(--ac-surface) 88%, transparent)` agar lintasan SVG tidak merusak kontras; anchor section menggunakan `scroll-margin-top: 76px`.

---

## 5. Telemetri Performa & Kebijakan Aksesibilitas Motion (Terverifikasi)

- **Landing Frame Timing (`LANDING_MOTION_AND_PERFORMANCE_REPORT.md` & Post-Deploy Hotfix Chrome QA):** `53` frame `rAF` terukur selama scroll-reactive Canvas2D `#lpAmbientCanvas`, SVG SMIL, & interaksi Benchmark Chart: **`p50 = 16.7 ms`, `p95 = 17.0 ms`, `max = 17.1 ms` (~60 FPS)**, `0` `pageErrors`, `0px` horizontal overflow across `320px..1920px`.
- **Ultra Motion Canvas2D + Spotlight (`DS-HF-006`):** `#lpAmbientCanvas` (DPR cap `<= 1.75`) menggambar gelombang Kawung & node vektor responsif terhadap kursor + kecepatan scroll (`scrollVelocityBoost`), berhenti otomatis via `IntersectionObserver`, `document.hidden`, `#lpMotionToggle`, dan `@media (prefers-reduced-motion: reduce)`.
- **Global Motion Verification Matrix (`GLOBAL_MOTION_VERIFICATION_MATRIX.csv`):** **`31/31 PASS`** (Landing Hero, `R6F-01`, `/ketentuan.html`, `/methodology.html`, `/trust.html`, `/bantuan-publik`, seluruh `21` rute Workspace, Admin Console sub-tab, Command Palette Modal `acModalEnter`, & Mobile Drawer `375px` `acSheetSlideUp`).
- **Reduced-Motion Hard Rule (`public/css/tokens.css` L247-254):** `@media (prefers-reduced-motion: reduce)` memaksa `animation-duration: 0.01ms !important`, `animation-iteration-count: 1 !important`, `transition-duration: 0.01ms !important`, dan `scroll-behavior: auto !important`, sekaligus membuka seluruh teks/garis SVG ke `opacity: 1` & `stroke-dashoffset: 0`.
