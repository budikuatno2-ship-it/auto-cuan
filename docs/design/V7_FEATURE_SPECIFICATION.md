# V7_FEATURE_SPECIFICATION.md — Spesifikasi Lengkap Halaman, RBAC, Fitur Produk, Chart Engine & Kontrak Data Auto Cuan V7

> Dokumen ini mengonsolidasikan spesifikasi fungsional dan arsitektur aktual pada `D:\auto-cuan-4ra` (seluruh modul Fase 4R, QA Fase 5, Refinement Fase 6, Landing Creative Edition, dan Pre-Cutover Hardening).

---

## 1. Peta Permukaan Publik, Autentikasi & Routing (`public/` & `vercel.json` / `server.js`)

| Rute Publik | Berkas Tujuan | Kontrol Tema & Navigasi | Kontrak Utama & Gate |
|---|---|---|---|
| `/`, `/landing`, `/index.html`, `/preview/landing` | `public/landing.html`, `public/css/landing.css`, `public/js/landing.js` | `ac_theme` (`public/js/theme-boot.js`), CSS terisolasi, `#lpMotionToggle` | Landing Creative Edition (*Living Batik Observatory & Cinematic Cockpit*); data publik jujur via `GET /api/landing-snapshot` tanpa data broker mentah; seluruh CTA fitur privat diarahkan ke `/masuk?next=...`; `/preview/landing` nonaktif di `NODE_ENV=production`. |
| `/masuk`, `/daftar`, `/reset-password` | `public/auth.html`, `public/css/auth.css`, `public/js/auth-public.js` | `ac_theme`, `ArrowLeft + Kembali ke Beranda` (`href="/"`), `100dvh` Zoom 200% aman | Pendaftaran Gmail + S&K wajib (`TERMS_ACCEPTANCE_REQUIRED`), kode rujukan `AC-[A-F0-9]{6}` + token Base32 Telegram `XXXX-XXXX` tampil HANYA pasca-konfirmasi server (`10s` `AbortController`), recovery 1-klik `Cek Lewat Masuk Akun`, reset OTP Telegram 6-digit, serta `sanitizeSafeNextUrl` mengizinkan `/analisis-saham` & `/analisis` dan memblokir host eksternal / CRLF / `@` / `\\`. |
| `/ketentuan` | `public/ketentuan.html`, `public/css/public-pages.css`, `public/js/public-pages.js` | `ac_theme`, sticky/responsive TOC scroll-spy, `Kembali ke Beranda` | Mempertahankan utuh 12 Pasal Ketentuan Layanan & 8 Batasan Risiko (`v1`), draft pendaftaran di `/daftar` dilindungi oleh `sessionStorage` opsional (`ac_reg_draft_v1`) saat membuka Ketentuan. |
| `/methodology.html`, `/trust.html`, `/bantuan-publik` | `public/methodology.html`, `public/trust.html`, `public/public-support.html` | `ac_theme`, `public/css/public-pages.css`, `Kembali ke Beranda` | Metodologi 8 Pilar & akurasi jujur; halaman Trust & Keamanan memakai kanal pihak pertama `https://autocuan.web.id/bantuan-publik` (juga di `public/.well-known/security.txt`) dengan **0 tautan GitHub pribadi**; Bantuan Publik FAQ + form antrean `PUB-*` ber-rate-limit IP. |
| `/maintenance.html`, `/404.html`, `/register.html` | `public/maintenance.html`, `public/404.html`, `public/register.html` | `ac_theme`, `public/css/public-pages.css`, `Kembali ke Beranda` | Halaman layanan/error/register terpadu dalam sistem desain `Limestone / Obsidian`, bebas tanggal usang dan bebas CSS inline gelap legacy. |

### Unifikasi Rute Legacy Workspace -> Shell Kanonik (`public/app.html`)
Rute `/app`, `/chart`, `/dashboard`, `/screener`, `/analisis-saham`, `/sektor-hot`, `/bandarmologi`, `/broksum`, `/ranking`, `/financial`, `/struktur-pasar`, `/watchlist`, `/portofolio`, `/portfolio`, `/track-record`, `/kelola-keuangan`, `/catatan-admin`, `/pattern-radar`, `/admin`, `/admin-console`, `/subscription`, dan `/langganan` diarahkan melayani `public/app.html` (`public/js/app.js`) sambil melestarikan query `ticker`, `tf`, `tab` lewat `?next=...` bila belum terautentikasi.

---

## 2. Arsitektur Keamanan & Kontrol Akses 6 Tier (`RBAC`)

| Tier / Role | Akses Halaman & API Workspace | Kebijakan Pelucutan Data (*Stripping*) & Gate |
|---|---|---|
| `GUEST` (belum login) | `401 Unauthorized` pada `/api/workspace/*` & rute legacy privat (`/api/pattern-radar`, `/api/bandarmologi`, `/api/intel`, `/api/backtest`, `/api/fast-bundle`) | Hanya dapat mengakses rute publik (`/`, `/api/landing-snapshot` teredaksi, `/masuk`, `/daftar`, `/ketentuan`, `/methodology.html`, `/trust.html`, `/bantuan-publik`). |
| `FREE` | Dashboard (Top 5 **teredaksi**), Watchlist/Pusat Akun/Langganan/Bantuan dasar | `planRedactedForTier: true`: Entry, SL, TP1, TP2, R:R, dan `adjustedExecutionLevels` dilucuti di server; HTTP `403` pada Screener, Intraday Chart, Bandarmologi, Broker Hunter, Sinyal Intelijen, dan Trade Plan. |
| `PRO` | Penuh akses Screener, Riset 8 Lensa, Chart MTF, Watchlist, Portfolio, Track Record, Kelola Keuangan | `403` pada fitur khusus VIP tertentu bila berlaku serta `403` ketat pada `/api/workspace/pattern-radar` dan `/api/workspace/admin-console/*`. |
| `VIP` | Penuh akses anggota termasuk Three-Horizon lengkap | `403` ketat pada `pattern-radar` dan `admin-console`. |
| `LIFETIME` | Dilindungi eksplisit di `lib/subscription-capability.js` & `isProOrHigherRole` (`5C-02`) | Hak seumur hidup tidak pernah diturunkan oleh checkout biasa, trial, ataupun kupon. |
| `ADMIN` | Akses penuh seluruh `21` rute termasuk Pattern Radar & Admin Console `11` sub-tab | Diproteksi berlapis oleh `verifyActiveAdmin(session, db)` fail-closed (`206adf77`: `503` saat DB error/absen, `403` jika akun tidak ada atau role dicabut), perlindungan akun admin utama abadi `budi` (`id = b9e519bf-c4fa-4c1c-9e78-fce4125aa310`), pencabutan sesi instan `app_users.session_revoked_at`, & penolakan self-lockout admin terakhir (`409`). |

---

## 3. Spesifikasi 21 Rute App Shell (`public/app.html` & `public/js/modules/`)

1. **`Utama`:**
   - `#01 Dashboard` (`dashboard-desk.js`): 4 KPI pasar (IHSG tanpa sinyal BUY/SELL, Napas Pasar BEI 963 emiten, Konteks Aliran Asing, Status EOD/Freshness), grafik ECharts IHSG, **Top 5 Radar Lintas Horizon** (`lib/top5-store.js` & `top5-lineage-evaluator.js`) + riwayat revisi/hasil (`top5-history`), Sektor Hot & Watchlist ringkas. Latensi hangat `/api/workspace/dashboard` dipangkas menjadi median `121,7 ms` lewat cache TTL 30s + `fs.statSync` fingerprint di `getSectorRadarGroups()`.
   - `#02 Screener` (`screener-workspace.js`): Dua sub-tab dalam satu menu: (a) **Screener Resmi Auto Cuan** (Three-Horizon: *Potensi Besok 1-5H*, *Short Swing 3-10H*, *Swing 7-30H*, 8 Pilar Data Nyata SQLite+KSEI, All-Price `>= Rp 1` inkl. FCA, badge `BARU`/`LANJUT`, `pillarsDetailed` bebas `[object Object]`, penyebut `Gate*` dinamis server, slide-over Inspector `400-420px`); (b) **Custom Screener & Saved Presets** (`lib/manual-screener.js`, 17 bidang whitelist, 9 operator, AND/OR, null!=0, PER negatif terlindungi, maks 200 hasil, label wajib *"Filter Mandiri Pengguna (Bukan Sinyal Resmi Auto Cuan)"*, simpan ke `user_screener_presets`).

2. **`Pasar & Riset` (10 Menu):**
   - `#03 Sektor Hot` (`sector-bandar.js`): Treemap ECharts 11 sektor BEI berbasis nilai transaksi (`M`) & breadth + klasemen 79 Grup/Konglomerasi klik-ke-emiten.
   - `#04 Catatan Admin` (`account-subscription-notes.js`): Briefing terpisah jadwal vs status eksekusi, tab `Aktif`/`Kedaluwarsa`/`Draft` (Draft tersembunyi dari non-admin), filter `DayTrade`/`Swing`, Range Bar visual R/R tanpa menggantikan harga pasar null dengan `zone_mid`, drawer CRUD ADMIN-only, & banner fokus pada Chart Workstation (`pendingCatatanFocus.note`).
   - `#05 Analisis Saham & Chart Workstation` (`public/js/chart/*.js` + `stock-ai-panel.js`): Lihat Bagian 4 lengkap.
   - `#06 Bandarmologi` (`sector-bandar.js`): Jendela `1H..20H` berlabel hari bursa aktual, paritas mutlak `Domestik = ALL - Foreign`, sakelar Netto/Bruto, grafik ECharts multi-jendela, tanpa menyamarkan proxy OHLCV sebagai broker summary.
   - `#07 Sinyal Intelijen` (`intel-broker-insider.js`): Kisi sinyal paginasi (CR3/CR5, akumulasi, konfluensi RSI14), zero klaim profit.
   - `#08 Broker Hunter` (`intel-broker-insider.js`): Arus pembelian/penjualan sekuritas `1d/7d/30d` terintegrasi filter & tabel aksesibel.
   - `#09 Insider` (`intel-broker-insider.js`, `lib/canonical-insider-source.js`, `lib/insider-network-service.js`): 4 sub-tab (Graf Afiliasi **Cytoscape.js** dinamis per emiten + tabel paralel, Kepemilikan KSEI resmi 961+ emiten memisahkan `Pengendali/UBO` ber-bukti vs `Pemegang Mayor >=20% Non-Pengendali`, Perubahan Kepemilikan, Transaksi Insider tanpa false `DATA_UNAVAILABLE`).
   - `#10 Ranking` (`ranking-financial-structure.js`): Daftar kompetitif 860-963 emiten + badge `TIE`, `null-last`, pill mobile scroll-safe.
   - `#11 Financial` (`ranking-financial-structure.js`, `lib/financial-fundamentals-adapter.js`, `lib/financial-snapshot.js`, `lib/financial-window-store.js`): Laba Rugi, Neraca, Arus Kas, Rasio **8 Kuartal & TTM** dalam satuan `M` (bebas bug `/1000`), ECharts bar chart, status jujur `DATA_UNAVAILABLE` untuk emiten tanpa laporan.
   - `#12 Struktur Pasar` (`ranking-financial-structure.js`): Paginasi penuh 963 emiten (50/100/200 baris, bebas slice cap `.slice(0,80)`), sebaran sektor ECharts, Free Float BEI vs KSEI, HSC fail-closed (`LOW_FLOAT_UNVERIFIED` jika bukti KSEI/BEI absen), & sticky kolom 1 selaras Light/Dark.

3. **`Pantau` (4 Menu):**
   - `#13 Watchlist` (`watchlist-workspace.js`): Multi-daftar pantau per `userId`, tambah dari 963 emiten, harga target & catatan, Toast Undo 5 detik, penyimpanan tahan lama di `AUTO_CUAN_PERSONAL_STORE_DIR` pada produksi (`DS-PC` cutover).
   - `#14 Portfolio` (`portfolio-workspace.js`): 7 sub-tab (`Hari Ini`, `Rencana Posisi`, `Posisi Aktif & Ledger`, `Transaksi & Kas`, `Risk Lab & Skenario`, `Jurnal`, `Asisten AI`), akuntansi `1 Lot = 100 lembar`, weighted-avg cost, urutan deterministik transaksi hari sama (`DEPOSIT` mendahului `BUY`), penolakan oversell/kas kurang/harga `<=0`, pemisahan P&L terealisasi vs dividen vs belum terealisasi, & alokasi ECharts.
   - `#15 Track Record & Strategy Lab` (`track-record-money.js`, `strategy-lab.js`, `public/js/lib/bei-backtest-engine.js`, `public/js/workers/backtest-worker.js`): Pemisahan 3 arah (**Sinyal Resmi Auto Cuan** 100% cocok tabel resolved, **Realized P&L Portofolio**, **Strategy Lab Kausal** dengan `REDUCED_PILLAR_HISTORICAL_EXPERIMENT`, `STORED_SIGNAL_REPLAY` fail-closed tanpa fallback sintetik, `FULL_8_PILLAR_HISTORICAL_REPLAY` berstatus `BLOCKED` multi-tahun, rentang tanggal `#slStartDateInp`/`#slEndDateInp`, warm-up ketat pra-start, `Chronological Holdout 70/30` & `Rolling/Expanding Walk-Forward` non-overlapping, `Wilson 95% CI` untuk `N<30`, biaya BEI `0,15%/0,25% + 1 tick slippage`, gap-through SL, `BLOCKED_UNADJUSTED_CORP_ACTION`, dan 20 Validity Hazards).
   - `#16 Kelola Keuangan` (`track-record-money.js`): Spreadsheet arus kas desktop (`SUM`/`AVERAGE`/`MIN`/`MAX` whitelist, **0 `eval()`**), Kalkulator Ukuran Posisi BEI (`ACSizing`: slippage fraksi tick dulu lalu broker fee, FCA Rp1), + **Touch Card-Entry Mode (`<768px`)**, bebas pencampuran P&L trading.

4. **`Akun & Dukungan` (3 Menu):**
   - `#17 Pusat Akun` (`account-subscription-notes.js`): 6 sub-tab (`Profil`, `Keamanan & Sesi` termasuk device sessions & revocation, `Telegram`, `AI Pribadi BYOK` terenkripsi `AES-256-GCM` write-only + Anti-SSRF DNS pinning, `Preferensi` densitas/tema, `Ketentuan`).
   - `#18 Langganan VIP` (`account-subscription-notes.js`): 4 paket (`PREMIUM_1_MONTH`, `PREMIUM_2_MONTHS`, `PREMIUM_3_MONTHS`, `LIFETIME`), kupon atomik 1-slot melalui Supabase RPC di produksi (penolakan `simOutcome=approved`, dukung 11-char `VOUCHER_CODE_PEPPER`), prioritas rekening transfer bank live dari `subscription_payment_settings` (`BCA / 4231080125 / Budi Kuatno`).
   - `#19 Pusat Bantuan & Si Mata AI` (`support-center.js`): 6 sub-tampilan (`Chat Admin` dua arah, `Lapor Bug` auto-capture rute asal + lampiran gambar PNG/JPEG/WEBP tervalidasi magic-bytes maks 5 MB + sensor secret linear anti-ReDoS, `Saran`, `Panduan & Asisten Edukasi Si Mata` berlabel permanen bukan admin manusia + batas prompt injection + tombol 1-klik hubungi admin, `Riwayat Tiket`, `Status Layanan BEI`).

5. **`Administrasi` (`ADMIN`-Only, 2 Menu):**
   - `#20 Pattern Radar` (`pattern-radar.js`): Snapshot historis EOD berstatus `CANDIDATE | CONFIRMED | INVALIDATED | EXPIRED` berbasis `BAR_CLOSE`, filter keluarga/arah/status/tanggal, fokus 1-klik ke Chart (`pendingPatternFocus`).
   - `#21 Konsol Admin` (`admin-console-workspace.js`, `routes/admin.js`, `lib/admin-workspace-service.js`): `11` sub-tab operasional & dukungan (*Ringkasan, Online tanpa paparan IP sembarangan, Persetujuan Akun & Device, Manajemen Pengguna, Maintenance, Kupon SSOT, Pengumuman/WhatsNew, Performa & Jadwal Pipeline 7-Hari + Kuota Arjum 2 Kartu + DB Maintenance/KSEI, Keamanan UFW/Fail2ban & Log Audit terpisah dengan `AbortController <=10s`, Support Inbox `admin_only` internal notes, & AI Provider Manager + Telegram Admin Support*).

---

## 4. Spesifikasi Teknis Chart Workstation & Kontrak Matematika (`§106` & `§107` Dipertahankan Utuh)

- **Destination & Handover Contract:**
  - Sidebar navigasi (`RESEARCH` / `Pasar & Riset`): `#tabChartWorkstation` (`data-sidebar-page="chart"`, `data-analysis-tab="chart"`, `data-tab="chart"`).
  - In-shell lens: `#tabChartWorkstationLens` (`data-subtab="chart"`).
  - Legacy backward-compatible entries wajib tetap aktif: `#tabAnalisisChart` & `#tabAnalisisVision` (sync `active` + `aria-selected` seirama), deep link `/analisis?tab=chart` & `/analisis-saham?ticker=...&tf=...`, public handoff `OpenChartWorkstation` / `root.openChartWorkstation(ticker, options)` menerima `preset` dan `planLevels`.
- **Engine Terpilih:** `Lightweight Charts v5` (`Apache-2.0`, `public/vendor/lightweight-charts-v5.min.js`) dengan `Atomic Swap Without Flash` (`DS-P6-036`), `AbortController` + monotonic `requestGen`, 5 mode preset (`Simpel | Scalping | Swing | Investor | Pro`), 6 timeframe (`5m | 15m | 30m | 1H | 1D | 1W`), Dual View `1D+1H`, Fullscreen 3-mode (`>=90%` area), Bar Replay zero-future-leakage (`cutoff - 30` bar), 10 Drawing Tools + Magnet OHLC + Undo/Redo + Lock/Hide + persistensi `localStorage` v2, & `≤3` badge harga kanan (`M/T`).
- **Kontrak Matematika Indikator (`FIX-19..23`):**
  1. **RSI (Wilder Smoothing / RMA):** Wajib `alpha = 1 / period`, seeded dari rata-rata sederhana `period` gain/loss pertama, identik dengan [`lib/daily-rsi.js`](../../lib/daily-rsi.js) pada `public/chart-workstation.js`, `api/candles.js` (`calcRSI`), `api/quote.js` (`calcRSI`), dan `lib/chart-image-renderer.js` (`rsiSeries`). Deret dengan elemen non-finite gagal tertutup (`fail-closed`). Flat price `avgGain === 0 && avgLoss === 0` mengikuti konvensi `50`.
  2. **SMA / EMA / Bollinger / CMF / ATR:** Non-finite dilewati/diisolasi (`DS-P6-038`: `ema`, `rsi`, `atr`, `bandarLpm` di `public/js/chart/indicators-engine.js`) tanpa memfabrikasi `0` saat warmup; CMF (`Chaikin Money Flow`) bernilai `undefined` selama warmup dan mulai tepat di indeks `period - 1` (`0` adalah nilai valid bila volume nol, bukan pengisi warmup).
  3. **Trading Plan SSOT & BEI Tick Size (`getIdxTickSize`):** Level dihitung eksklusif dari **closed bars** (mengecualikan live candle terakhir yang belum tutup), dipetakan lewat `lib/idx-tick.js` (`<200: 1`, `200-499: 2`, `500-1999: 5`, `2000-4999: 10`, `>=5000: 25`; papan **FCA / Akselerasi menggunakan tick size Rp 1**), minimum gerbang **R/R >= 1.5** (flag bypass seperti `forceUnsafeRR` hanya sah untuk test terisolasi dengan opt-in eksplisit `__allowTestForceUnsafe`). Render di kanvas menggunakan `series.createPriceLine(...)` dengan `axisLabelVisible: true` pada empat kunci tetap (`entry`, `sl`, `tp1`, `tp2`) dan bersihkan `__acPlanPriceLines` sebelum menggambar ulang.
  4. **`V3_004` Historical Similarity (Fail-Closed):** Normalisasi **z-score** diikuti **Pearson correlation (NCC)**, `maxMatches = 5`, `minGap = floor(windowSize / 2)`; bila histori kurang atau non-finite mengembalikan `{ insufficientData: true, matches: [], consensusPath: [] }`.
  5. **`V3_015` Volatility Cone (Fail-Closed):** Proyeksi cone berbasis **sqrt-of-time** (`sqrt(t)`) atas standar deviasi harian log-return (default lookback `60` bar, horizon `20` hari) dengan pita kepercayaan **`z = 1.0`, `z = 1.645`, dan `z = 1.96`**, tetap monotonik (`lower <= mid <= upper`) pasca pembulatan tick BEI; bila gagal mengembalikan `{ insufficientData: true, dailySigma: null, bands: [] }`.
- **Standar AntiSlop Numeric-Integrity:**
  - *Never invent numbers.* Data kosong pada layer data wajib bernilai `null` atau `{ insufficientData: true }` (bukan `0`), dan pada antarmuka dirender sebagai placeholder eksplisit (`—` / `--` sesuai konteks Anti-Slop sel numerik vs prosa). Nilai `^JKSE` volume nol menonaktifkan indikator berbasis volume; status `PROVIDER_UNAVAILABLE` (`ABBA`) menyatakan data penyedia kosong secara jujur.

---

## 5. Keterbatasan Jujur & Peta Backlog V8/V9 (`V8_V9_BACKLOG.md`)

1. **PostgreSQL Production SQL Gate:** 10 tabel & RPC V7 pada `V7_SUPABASE_MIGRATION_BUNDLE.sql` telah lulus 100% di engine PostgreSQL nyata (`@electric-sql/pglite@0.6.1`), namun eksekusi di database Supabase produksi menunggu eksekusi Owner di Supabase Dashboard SQL Editor (karena `SUPABASE_DB_URL` / Management token tidak disimpan di VPS/lokal demi keamanan).
2. **Data Feeds & Redistribusi (`DS-SEC-005`):** Cakupan `4H` intraday tetap `DEFERRED` (sesi BEI Sen-Kam vs Jumat); rilis komersial publik atas feed Yahoo/broker mentah dibatasi ketentuan penyedia; Backtest `Full 8-Pillar Multi-Year Replay` tetap `BLOCKED` selama histori broksum multi-tahun belum penuh.
3. **Sisa Test Legacy V6 Non-Material:** Daftar `51` test lama V6/domain-sweep non-blocking (`date fixtures`, `NTFS chmod`, `removed V6 HTML`) terdokumentasi eksplisit di `D:\AUTO_CUAN_V7_PLANNING\V7_FINAL_DEPLOYMENT\V8_V9_BACKLOG.md`.
