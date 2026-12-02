/* Auto Cuan Landing Creative Edition Controller
   Real public endpoints only: /api/landing-snapshot, /api/market/eod-status, /api/chart?ticker=BBCA, /api/sektor.
   Position sizing via window.ACSizing; lightweight motion via window.MotionMini + CSS/WAAPI. */
(function () {
  'use strict';

  var nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  var nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var htmlEl = document.documentElement;

  var themeBtn = document.getElementById('lpThemeBtn');
  if (themeBtn && window.ACTheme && typeof window.ACTheme.bindToggle === 'function') {
    window.ACTheme.bindToggle(themeBtn);
    themeBtn.addEventListener('click', function () {
      htmlEl.classList.add('lp-theme-switching');
      clearTimeout(themeBtn._lpThemeTimer);
      themeBtn._lpThemeTimer = setTimeout(function () {
        htmlEl.classList.remove('lp-theme-switching');
      }, 320);
    });
  }

  function isMotionReduced() {
    return htmlEl.classList.contains('ac-motion-paused') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  var heroAmbientSvg = document.getElementById('lpHeroAmbientSvg');
  function syncSvgAnimations() {
    if (!heroAmbientSvg || typeof heroAmbientSvg.pauseAnimations !== 'function') return;
    try {
      var pause = isMotionReduced() || document.hidden || (heroSectionEl && !heroSectionEl.classList.contains('is-inview'));
      if (pause) heroAmbientSvg.pauseAnimations();
      else heroAmbientSvg.unpauseAnimations();
    } catch (_) {}
  }

  var motionBtn = document.getElementById('lpMotionToggle');
  function applyMotionPaused(paused) {
    htmlEl.classList.toggle('ac-motion-paused', Boolean(paused));
    try { localStorage.setItem('ac_motion_paused', paused ? '1' : '0'); } catch (_) {}
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      motionBtn.setAttribute('aria-label', paused ? 'Lanjutkan animasi dekoratif' : 'Jeda animasi dekoratif');
    }
    syncSvgAnimations();
  }
  try { applyMotionPaused(localStorage.getItem('ac_motion_paused') === '1'); } catch (_) {}
  if (motionBtn) {
    motionBtn.addEventListener('click', function () {
      applyMotionPaused(!htmlEl.classList.contains('ac-motion-paused'));
    });
  }

  if (window.ACIcons) window.ACIcons.hydrate(document);

  // Mobile Drawer
  var hamburgerBtn = document.getElementById('lpHamburger');
  var mobileDrawer = document.getElementById('lpMobileDrawer');
  var drawerTrap = null;
  function closeDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.classList.remove('is-open');
    mobileDrawer.hidden = true;
    if (hamburgerBtn) hamburgerBtn.setAttribute('aria-expanded', 'false');
    if (drawerTrap && typeof drawerTrap.deactivate === 'function') drawerTrap.deactivate();
  }
  function openDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.hidden = false;
    void mobileDrawer.offsetWidth;
    mobileDrawer.classList.add('is-open');
    if (hamburgerBtn) hamburgerBtn.setAttribute('aria-expanded', 'true');
    if (window.focusTrap && typeof window.focusTrap.createFocusTrap === 'function') {
      try {
        drawerTrap = window.focusTrap.createFocusTrap(mobileDrawer, {
          allowOutsideClick: true,
          escapeDeactivates: true,
          onDeactivate: closeDrawer
        });
        drawerTrap.activate();
      } catch (_) {}
    }
  }
  if (hamburgerBtn && mobileDrawer) {
    hamburgerBtn.addEventListener('click', function () {
      if (mobileDrawer.hidden) openDrawer();
      else closeDrawer();
    });
    mobileDrawer.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeDrawer);
    });
  }

  document.addEventListener('visibilitychange', function () {
    htmlEl.classList.toggle('ac-tab-hidden', document.hidden);
    syncSvgAnimations();
  });

  // Scroll Progress, Multi-Layer Parallax, Observatory Spine, and Desktop Fine-Pointer Perspective
  var scrollProgEl = document.getElementById('lpScrollProgress');
  var heroSectionEl = document.querySelector('.lp-hero');
  var showcaseSectionEl = document.getElementById('lpShowcase');
  var stageEl = document.getElementById('lpStagePerspective');
  var obsSectionEl = document.getElementById('observatorium');
  var obsStepsWrap = document.getElementById('lpObsSteps');
  var scrollTickPending = false;

  function updateScrollProgress() {
    scrollTickPending = false;
    var sy = window.scrollY || window.pageYOffset || 0;
    var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var p = Math.max(0, Math.min(1, sy / docH));
    if (scrollProgEl) scrollProgEl.style.setProperty('--lp-scroll-p', p.toFixed(4));
    if (heroSectionEl && !isMotionReduced()) {
      var heroShift = Math.min(34, Math.max(0, sy * 0.055));
      var satShift = Math.max(-18, Math.min(0, -sy * 0.028));
      heroSectionEl.style.setProperty('--lp-hero-px', heroShift.toFixed(1) + 'px');
      heroSectionEl.style.setProperty('--lp-sat-px', satShift.toFixed(1) + 'px');
    }
    if (obsSectionEl && obsStepsWrap) {
      var rect = obsSectionEl.getBoundingClientRect();
      var span = Math.max(240, rect.height - window.innerHeight * 0.45);
      var railP = Math.max(0.14, Math.min(1, (window.innerHeight * 0.48 - rect.top) / span));
      obsStepsWrap.style.setProperty('--obs-rail-p', railP.toFixed(3));
    }
  }
  window.addEventListener('scroll', function () {
    if (!scrollTickPending) {
      scrollTickPending = true;
      requestAnimationFrame(updateScrollProgress);
    }
  }, { passive: true });
  updateScrollProgress();

  if (heroSectionEl && stageEl && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    var tiltRaf = false;
    var nextRx = 0;
    var nextRy = 0;
    var nextBgX = 0;
    var nextBgY = 0;
    heroSectionEl.addEventListener('pointermove', function (ev) {
      if (isMotionReduced() || window.innerWidth <= 1120) return;
      var rect = heroSectionEl.getBoundingClientRect();
      var nx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) - 0.5;
      var ny = ((ev.clientY - rect.top) / Math.max(1, rect.height)) - 0.5;
      nextRy = Math.max(-2.6, Math.min(2.6, nx * 5.0));
      nextRx = Math.max(-2.0, Math.min(2.0, -ny * 3.8));
      nextBgX = Math.max(-14, Math.min(14, -nx * 24));
      nextBgY = Math.max(-10, Math.min(10, -ny * 18));
      if (!tiltRaf) {
        tiltRaf = true;
        requestAnimationFrame(function () {
          tiltRaf = false;
          stageEl.style.setProperty('--lp-tilt-x', nextRx.toFixed(2) + 'deg');
          stageEl.style.setProperty('--lp-tilt-y', nextRy.toFixed(2) + 'deg');
          heroSectionEl.style.setProperty('--lp-bg-x', nextBgX.toFixed(1) + 'px');
          heroSectionEl.style.setProperty('--lp-bg-y', nextBgY.toFixed(1) + 'px');
        });
      }
    }, { passive: true });
    heroSectionEl.addEventListener('pointerleave', function () {
      stageEl.style.setProperty('--lp-tilt-x', '0deg');
      stageEl.style.setProperty('--lp-tilt-y', '0deg');
      heroSectionEl.style.setProperty('--lp-bg-x', '0px');
      heroSectionEl.style.setProperty('--lp-bg-y', '0px');
    });
  }

  if (window.IntersectionObserver) {
    var ambientIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.classList.toggle('is-inview', entry.isIntersecting);
        if (entry.target === heroSectionEl) syncSvgAnimations();
      });
    }, { threshold: 0.02 });
    if (heroSectionEl) ambientIo.observe(heroSectionEl);
    if (showcaseSectionEl) ambientIo.observe(showcaseSectionEl);
  }
  syncSvgAnimations();

  var revealEls = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (window.IntersectionObserver && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  // Interactive 8-Pillar Batik SVG Compass + Index
  var PILLAR_EXPLANATIONS = [
    { tag: '01 · TREN & STRUKTUR', text: 'Memastikan posisi harga berada selaras di atas struktur EMA20, EMA50, dan EMA200 serta kemiringan tren yang terkonfirmasi.' },
    { tag: '02 · MOMENTUM RSI', text: 'Mengukur kekuatan tarikan harga (RSI 14 & perubahan 5 hari) agar masuk pada dorongan sehat sebelum jenuh beli ekstrem.' },
    { tag: '03 · VOLUME & AKUMULASI', text: 'Memvalidasi lonjakan volume terhadap rata-rata 20 hari (Vol Ratio) untuk menghindari breakout semu pada emiten sepi.' },
    { tag: '04 · BANDARMOLOGI BROKER', text: 'Menilai arus akumulasi vs distribusi top broker dan net concentration ratio pada sesi terakhir.' },
    { tag: '05 · ARUS ASING', text: 'Melacak Net Foreign Buy/Sell serta rasio konsistensi modal asing pada saham likuid BEI.' },
    { tag: '06 · FUNDAMENTAL EMITEN', text: 'Menyaring laba bersih, pertumbuhan pendapatan, dan rasio utang untuk menjaga kualitas emiten pada horizon Position & Swing.' },
    { tag: '07 · LIKUIDITAS BEI', text: 'Mengukur rata-rata nilai transaksi harian (ADTV 20 hari) serta status papan FCA demi kemudahan eksekusi.' },
    { tag: '08 · RISIKO & SIZING BEI', text: 'Menetapkan batas invalidasi Stop Loss berdasar fraksi tick BEI dan rasio imbal hasil bersih pasca-biaya sekuritas.' }
  ];

  var pillarButtons = Array.prototype.slice.call(document.querySelectorAll('#lpPillarLedger .lp-pillar-item'));
  pillarButtons.forEach(function (b, idx) { b.style.setProperty('--pillar-i', String(idx)); });
  var compassNodes = Array.prototype.slice.call(document.querySelectorAll('#lpCompassNodes .lp-cmp-node'));
  var compassNeedle = document.getElementById('lpCompassNeedle');
  var compassHubNum = document.getElementById('lpCompassHubNum');
  var pillarTagEl = document.getElementById('lpPillarDetailTag');
  var pillarTextEl = document.getElementById('lpPillarDetailText');
  var pillarDetailBarEl = document.getElementById('lpPillarDetailBar');

  function selectPillar(idx) {
    var i = Math.max(0, Math.min(7, Number(idx) || 0));
    pillarButtons.forEach(function (b, bIdx) { b.classList.toggle('is-active', bIdx === i); });
    compassNodes.forEach(function (n, nIdx) { n.classList.toggle('is-active', nIdx === i); });
    if (compassNeedle) compassNeedle.style.transform = 'rotate(' + (i * 45) + 'deg)';
    if (compassHubNum) compassHubNum.textContent = '0' + (i + 1);
    var info = PILLAR_EXPLANATIONS[i] || PILLAR_EXPLANATIONS[0];
    if (pillarTagEl) pillarTagEl.textContent = info.tag;
    if (pillarTextEl) pillarTextEl.textContent = info.text;
    if (pillarDetailBarEl && !isMotionReduced()) {
      pillarDetailBarEl.classList.remove('is-pulsing');
      void pillarDetailBarEl.offsetWidth;
      pillarDetailBarEl.classList.add('is-pulsing');
    }
  }
  pillarButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectPillar(Number(btn.getAttribute('data-pillar-idx') || 0));
    });
  });
  compassNodes.forEach(function (node) {
    node.addEventListener('click', function () {
      selectPillar(Number(node.getAttribute('data-compass-idx') || 0));
    });
    node.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        selectPillar(Number(node.getAttribute('data-compass-idx') || 0));
      }
    });
  });

  // Sticky 5-Chapter Product Observatory
  var OBS_CHAPTERS = [
    {
      kicker: 'BAB 01 · PENYARINGAN HARIAN',
      badge: 'Aktif · 3 Horizon',
      title: 'Corong Validasi: Semesta BEI -> Top 20 -> Radar Top 5',
      notes: [
        ['Sumber', 'SQLite market_rows + Three-Horizon EOD'],
        ['Kebijakan Tamu', 'Level Entry/SL/TP berbayar terkunci aman']
      ],
      svg: function (snapMeta) {
        var uText = snapMeta && snapMeta.uCount ? (nfInt.format(snapMeta.uCount) + ' Emiten BEI') : 'Semesta BEI';
        return '<svg viewBox="0 0 540 230" role="img" aria-label="Diagram alur penyaringan screener">' +
          '<rect x="18" y="34" width="144" height="162" rx="8" fill="var(--ac-surface)" stroke="var(--ac-border-strong)" stroke-width="1.4"/>' +
          '<text x="90" y="72" text-anchor="middle" fill="var(--ac-ink-3)" font-size="11" font-family="var(--ac-font-mono)">SEMESTA BEI</text>' +
          '<text x="90" y="106" text-anchor="middle" fill="var(--ac-ink)" font-size="16" font-weight="800">' + uText + '</text>' +
          '<text x="90" y="138" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Filter likuiditas &amp; papan</text>' +
          '<path class="lp-ema-line lp-obs-flow-dash" d="M 162 115 L 204 115" stroke="var(--ac-brand)" stroke-width="2.4" fill="none"/>' +
          '<rect x="204" y="48" width="140" height="134" rx="8" fill="var(--ac-surface)" stroke="var(--ac-brand)" stroke-width="1.6"/>' +
          '<text x="274" y="84" text-anchor="middle" fill="var(--ac-brand)" font-size="11" font-family="var(--ac-font-mono)">THREE HORIZON</text>' +
          '<text x="274" y="114" text-anchor="middle" fill="var(--ac-ink)" font-size="15" font-weight="800">Top 20 / Horizon</text>' +
          '<text x="274" y="142" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Swing · Short · Besok</text>' +
          '<path class="lp-ema-line lp-obs-flow-dash" d="M 344 115 L 384 115" stroke="var(--ac-accent-gold)" stroke-width="2.4" fill="none"/>' +
          '<rect x="384" y="64" width="138" height="102" rx="8" fill="var(--ac-brand-soft)" stroke="var(--ac-brand)" stroke-width="1.8"/>' +
          '<text x="453" y="96" text-anchor="middle" fill="var(--ac-brand)" font-size="11" font-family="var(--ac-font-mono)">RADAR RESMI</text>' +
          '<text x="453" y="124" text-anchor="middle" fill="var(--ac-ink)" font-size="16" font-weight="800">Top 5 Valid</text>' +
          '<text x="453" y="148" text-anchor="middle" fill="var(--ac-ink-2)" font-size="10.5">Lolos aturan tick &amp; R:R</text>' +
        '</svg>';
      }
    },
    {
      kicker: 'BAB 02 · CHART WORKSTATION',
      badge: 'Aktif · 6 Timeframe',
      title: 'Kanvas Candlestick 6 Timeframe, 32 Indikator &amp; 9 Alat Gambar',
      notes: [
        ['Timeframe', '1D & 1W SQLite + 1H/30m/15m/5m sesi bursa'],
        ['Kanvas Aman', '0 animasi palsu di atas plot harga OHLC']
      ],
      svg: function () {
        var bars = [148, 140, 145, 132, 126, 134, 118, 108, 96, 104, 88, 72];
        var candles = bars.map(function (y, i) {
          var x = 44 + i * 38;
          var up = i % 3 !== 2;
          return '<g class="lp-c-item" style="--candle-i:' + i + '">' +
            '<line x1="' + x + '" y1="' + (y - 14) + '" x2="' + x + '" y2="' + (y + 34) + '" stroke="' + (up ? 'var(--ac-pos)' : 'var(--ac-neg)') + '" stroke-width="1.5"/>' +
            '<rect x="' + (x - 8) + '" y="' + y + '" width="16" height="20" rx="2" fill="' + (up ? 'var(--ac-pos)' : 'var(--ac-neg)') + '"/>' +
          '</g>';
        }).join('');
        return '<svg viewBox="0 0 540 230" role="img" aria-label="Ilustrasi chart workstation dan batas rencana">' +
          '<line x1="28" y1="62" x2="508" y2="62" stroke="var(--ac-pos)" stroke-dasharray="5 4" stroke-width="1.3"/>' +
          '<text x="456" y="55" fill="var(--ac-pos)" font-size="10.5" font-family="var(--ac-font-mono)">TP1 / R:R TERUKUR</text>' +
          '<line x1="28" y1="168" x2="508" y2="168" stroke="var(--ac-neg)" stroke-dasharray="5 4" stroke-width="1.3"/>' +
          '<text x="456" y="183" fill="var(--ac-neg)" font-size="10.5" font-family="var(--ac-font-mono)">BATAS STOP LOSS</text>' +
          '<polyline class="lp-ema-line" fill="none" stroke="var(--ac-accent-gold)" stroke-width="2" points="44,162 120,148 196,136 272,126 348,108 424,96 462,82"/>' +
          candles +
        '</svg>';
      }
    },
    {
      kicker: 'BAB 03 · ALIRAN DANA & KEPEMILIKAN',
      badge: 'Aktif + Batas Jujur',
      title: 'Paritas Domestik = ALL - Foreign &amp; Transparansi KSEI',
      notes: [
        ['Bandarmologi', 'Jendela 1H..20H bursa + KSEI >=20% non-pengendali'],
        ['Status Jujur', 'Partisipasi Asing ditandai Menunggu Feed bila feed absen']
      ],
      svg: function () {
        return '<svg viewBox="0 0 540 230" role="img" aria-label="Diagram aliran dana ALL minus Foreign menjadi Domestik">' +
          '<rect x="24" y="42" width="142" height="68" rx="8" fill="var(--ac-surface)" stroke="var(--ac-border-strong)"/>' +
          '<text x="95" y="69" text-anchor="middle" fill="var(--ac-ink-3)" font-size="10.5" font-family="var(--ac-font-mono)">TOTAL ARUS (ALL)</text>' +
          '<text x="95" y="92" text-anchor="middle" fill="var(--ac-ink)" font-size="13.5" font-weight="800">Arsip Broksum BEI</text>' +
          '<rect x="24" y="128" width="142" height="68" rx="8" fill="var(--ac-surface)" stroke="var(--ac-accent-gold)"/>' +
          '<text x="95" y="155" text-anchor="middle" fill="var(--ac-ink-3)" font-size="10.5" font-family="var(--ac-font-mono)">ASING (FOREIGN)</text>' +
          '<text x="95" y="178" text-anchor="middle" fill="var(--ac-ink)" font-size="13.5" font-weight="800">Net Buy / Sell</text>' +
          '<path class="lp-ema-line lp-obs-flow-dash" d="M 166 76 C 218 76, 224 115, 258 115 M 166 162 C 218 162, 224 115, 258 115" stroke="var(--ac-brand)" stroke-width="2.2" fill="none"/>' +
          '<rect x="258" y="68" width="256" height="98" rx="8" fill="var(--ac-brand-soft)" stroke="var(--ac-brand)" stroke-width="1.6"/>' +
          '<text x="386" y="98" text-anchor="middle" fill="var(--ac-brand)" font-size="11" font-family="var(--ac-font-mono)">HASIL PARITAS KAUSAL</text>' +
          '<text x="386" y="124" text-anchor="middle" fill="var(--ac-ink)" font-size="15" font-weight="800">Domestik = ALL - Foreign</text>' +
          '<text x="386" y="148" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Tanpa duplikasi sumber &amp; nol fabrikasi</text>' +
        '</svg>';
      }
    },
    {
      kicker: 'BAB 04 · FINANCIAL TTM & STRATEGY LAB',
      badge: 'Aktif · Kausal',
      title: 'Laporan 4 Kuartal Berurutan &amp; Uji Walk-Forward Kausal',
      notes: [
        ['Financial TTM', 'Menolak kuartal bolong atau double-count YTD'],
        ['Strategy Lab', 'Slippage BEI, SL-first intrabar & 0 lookahead']
      ],
      svg: function () {
        return '<svg viewBox="0 0 540 230" role="img" aria-label="Diagram walk-forward kausal Strategy Lab">' +
          '<rect x="26" y="44" width="220" height="58" rx="7" fill="var(--ac-surface)" stroke="var(--ac-border-strong)"/>' +
          '<text x="136" y="69" text-anchor="middle" fill="var(--ac-ink-3)" font-size="10.5" font-family="var(--ac-font-mono)">IN-SAMPLE (HISTORIS)</text>' +
          '<text x="136" y="89" text-anchor="middle" fill="var(--ac-ink)" font-size="13" font-weight="700">Jendela Latih Terkunci</text>' +
          '<line x1="256" y1="36" x2="256" y2="194" stroke="var(--ac-neg)" stroke-dasharray="4 4" stroke-width="1.5"/>' +
          '<text x="272" y="192" fill="var(--ac-neg)" font-size="10" font-family="var(--ac-font-mono)">BATAS TANPA LOOKAHEAD</text>' +
          '<rect x="282" y="112" width="232" height="58" rx="7" fill="var(--ac-brand-soft)" stroke="var(--ac-brand)" stroke-width="1.6"/>' +
          '<text x="398" y="137" text-anchor="middle" fill="var(--ac-brand)" font-size="10.5" font-family="var(--ac-font-mono)">OUT-OF-SAMPLE BERJALAN</text>' +
          '<text x="398" y="157" text-anchor="middle" fill="var(--ac-ink)" font-size="13" font-weight="700">Evaluasi + Biaya &amp; Wilson CI</text>' +
          '<path class="lp-ema-line" d="M 246 73 L 398 73 L 398 112" stroke="var(--ac-accent-gold)" stroke-width="2" fill="none"/>' +
        '</svg>';
      }
    },
    {
      kicker: 'BAB 05 · RISIKO LOT, CATATAN ADMIN & SI MATA',
      badge: 'Aktif · Workspace',
      title: 'Kalkulator Tick BEI, Portofolio 1 Lot=100 &amp; Asisten Si Mata',
      notes: [
        ['Portofolio Pribadi', 'Terpisah ketat dari Radar resmi Top 5'],
        ['Si Mata & Tiket', 'Jawaban berbasis dokumentasi + chat Admin']
      ],
      svg: function () {
        return '<svg viewBox="0 0 540 230" role="img" aria-label="Ringkasan manajemen risiko dan asisten Si Mata">' +
          '<rect x="26" y="40" width="150" height="150" rx="8" fill="var(--ac-surface)" stroke="var(--ac-border-strong)"/>' +
          '<text x="101" y="74" text-anchor="middle" fill="var(--ac-brand)" font-size="10.5" font-family="var(--ac-font-mono)">MANAJEMEN LOT</text>' +
          '<text x="101" y="106" text-anchor="middle" fill="var(--ac-ink)" font-size="14" font-weight="800">Tick + Fee BEI</text>' +
          '<text x="101" y="136" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Reguler &amp; FCA Rp 1</text>' +
          '<rect x="195" y="40" width="150" height="150" rx="8" fill="var(--ac-surface)" stroke="var(--ac-border-strong)"/>' +
          '<text x="270" y="74" text-anchor="middle" fill="var(--ac-brand)" font-size="10.5" font-family="var(--ac-font-mono)">JURNAL 1 LOT=100</text>' +
          '<text x="270" y="106" text-anchor="middle" fill="var(--ac-ink)" font-size="14" font-weight="800">Portofolio Real</text>' +
          '<text x="270" y="136" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Dividen &amp; stock split</text>' +
          '<rect x="364" y="40" width="150" height="150" rx="8" fill="var(--ac-brand-soft)" stroke="var(--ac-brand)"/>' +
          '<text x="439" y="74" text-anchor="middle" fill="var(--ac-brand)" font-size="10.5" font-family="var(--ac-font-mono)">BANTUAN RESMI</text>' +
          '<text x="439" y="106" text-anchor="middle" fill="var(--ac-ink)" font-size="14" font-weight="800">Si Mata &amp; Tiket</text>' +
          '<text x="439" y="136" text-anchor="middle" fill="var(--ac-ink-2)" font-size="11">Jalur Admin &amp; Telegram</text>' +
        '</svg>';
      }
    }
  ];

  var obsSteps = Array.prototype.slice.call(document.querySelectorAll('#lpObsSteps .lp-obs-step'));
  var obsMobileTabs = Array.prototype.slice.call(document.querySelectorAll('[data-obs-tab]'));
  var obsStage = document.getElementById('lpObsVisualStage');
  var obsKickerEl = document.getElementById('lpObsStageKicker');
  var obsBadgeEl = document.getElementById('lpObsStageBadge');
  var obsTitleEl = document.getElementById('lpObsStageTitle');
  var obsSvgHost = document.getElementById('lpObsSvgHost');
  var obsNotesEl = document.getElementById('lpObsStageNotes');
  var activeObsIdx = -1;
  var latestObsMeta = { uCount: null };

  function setActiveObservatory(idx, animateSwitch) {
    var i = Math.max(0, Math.min(OBS_CHAPTERS.length - 1, Number(idx) || 0));
    if (i === activeObsIdx && animateSwitch !== false) return;
    activeObsIdx = i;
    obsSteps.forEach(function (btn, bIdx) { btn.classList.toggle('is-active', bIdx === i); });
    obsMobileTabs.forEach(function (tab, tIdx) { tab.setAttribute('aria-selected', tIdx === i ? 'true' : 'false'); });

    var ch = OBS_CHAPTERS[i];
    if (obsKickerEl) obsKickerEl.textContent = ch.kicker;
    if (obsBadgeEl) obsBadgeEl.textContent = ch.badge;
    if (obsTitleEl) obsTitleEl.innerHTML = ch.title;
    if (obsSvgHost) obsSvgHost.innerHTML = ch.svg(latestObsMeta);
    if (obsNotesEl) {
      obsNotesEl.innerHTML = ch.notes.map(function (n) {
        return '<div class="lp-obs-note-pill"><strong>' + escapeHtml(n[0]) + ':</strong> ' + escapeHtml(n[1]) + '</div>';
      }).join('');
    }
    if (obsStage && animateSwitch !== false && !isMotionReduced()) {
      obsStage.classList.remove('is-switching');
      void obsStage.offsetWidth;
      obsStage.classList.add('is-switching');
      if (obsSvgHost && window.MotionMini) {
        try { window.MotionMini.animate(obsSvgHost, { opacity: [0.3, 1], transform: ['scale(0.975)', 'scale(1)'] }, { duration: 0.28 }); } catch (_) {}
      }
    }
  }

  obsSteps.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActiveObservatory(Number(btn.getAttribute('data-obs-idx') || 0), true);
    });
  });
  obsMobileTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      setActiveObservatory(Number(tab.getAttribute('data-obs-tab') || 0), true);
    });
  });
  document.querySelectorAll('[data-jump-obs]').forEach(function (lnk) {
    lnk.addEventListener('click', function () {
      setActiveObservatory(Number(lnk.getAttribute('data-jump-obs') || 0), true);
    });
  });
  if (window.IntersectionObserver && obsSteps.length) {
    var obsIo = new IntersectionObserver(function (entries) {
      if (window.innerWidth <= 960) return;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          setActiveObservatory(Number(entry.target.getAttribute('data-obs-idx') || 0), true);
        }
      });
    }, { threshold: 0.65, rootMargin: '-18% 0px -32% 0px' });
    obsSteps.forEach(function (el) { obsIo.observe(el); });
  }
  setActiveObservatory(0, false);

  // State & Fetch Helpers for Live Snapshot / Chart / Sectors
  var snapshotData = null;
  var activeHorizon = 'swing';
  var activeChartTicker = 'BBCA';
  var selectedPick = null;
  var sectorLoaded = false;

  function fetchJson(url) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 10000);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        return { ok: r.ok, data: data };
      });
    }).catch(function () {
      return { ok: false, data: null };
    }).finally(function () {
      clearTimeout(timer);
    });
  }

  function formatRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(v)));
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Animated Tab Indicator on Center Desk
  var deskTabs = Array.prototype.slice.call(document.querySelectorAll('[data-desk-tab]'));
  var tabIndicator = document.getElementById('lpTabIndicator');
  function moveTabIndicator(tabEl) {
    if (!tabIndicator || !tabEl) return;
    tabIndicator.style.width = tabEl.offsetWidth + 'px';
    tabIndicator.style.transform = 'translate3d(' + (tabEl.offsetLeft - 3) + 'px, 0, 0)';
  }

  function switchDeskTab(tabId) {
    var activeBtn = null;
    deskTabs.forEach(function (btn) {
      var sel = btn.getAttribute('data-desk-tab') === tabId;
      btn.setAttribute('aria-selected', sel ? 'true' : 'false');
      if (sel) activeBtn = btn;
    });
    moveTabIndicator(activeBtn);

    var panels = {
      screener: document.getElementById('deskPanelScreener'),
      chart: document.getElementById('deskPanelChart'),
      sector: document.getElementById('deskPanelSector'),
      pillar: document.getElementById('deskPanelPillar')
    };
    Object.keys(panels).forEach(function (k) {
      var p = panels[k];
      if (!p) return;
      if (k === tabId) {
        p.hidden = false;
        p.classList.remove('lp-panel-enter');
        void p.offsetWidth;
        p.classList.add('lp-panel-enter');
        if (window.MotionMini && !isMotionReduced()) {
          try { window.MotionMini.animate(p, { opacity: [0.35, 1], transform: ['translate3d(0,10px,0)', 'translate3d(0,0,0)'] }, { duration: 0.24 }); } catch (_) {}
        }
      } else {
        p.hidden = true;
      }
    });

    if (tabId === 'chart') loadChartPreview(activeChartTicker);
    if (tabId === 'sector' && !sectorLoaded) loadSectors();
    if (tabId === 'pillar') renderPillarBreakdown(selectedPick);
  }

  deskTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchDeskTab(btn.getAttribute('data-desk-tab'));
    });
  });
  window.addEventListener('resize', function () {
    var cur = deskTabs.find(function (b) { return b.getAttribute('aria-selected') === 'true'; });
    moveTabIndicator(cur);
  });
  setTimeout(function () {
    var cur = deskTabs.find(function (b) { return b.getAttribute('aria-selected') === 'true'; });
    moveTabIndicator(cur);
  }, 50);

  function getHorizonList(horizon) {
    if (!snapshotData) return [];
    var h = snapshotData.horizons || {};
    var node = h[horizon];
    var arr = Array.isArray(node) ? node : (node && Array.isArray(node.top5) ? node.top5 : []);
    if (!arr.length && Array.isArray(snapshotData.top_picks)) arr = snapshotData.top_picks;
    return arr.slice(0, 6);
  }

  function renderScreenerRows() {
    var tbody = document.getElementById('lpScreenerBody');
    if (!tbody) return;
    var rows = getHorizonList(activeHorizon);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="padding:20px; text-align:center; color:var(--ac-ink-3);">Data snapshot belum tersedia untuk horizon ini.</td></tr>';
      return;
    }
    if (!selectedPick || rows.indexOf(selectedPick) === -1) {
      selectedPick = rows[0];
    }
    tbody.innerHTML = rows.map(function (r, i) {
      var code = r.ticker || r.symbol || '-';
      var name = r.emiten || r.name || 'Emiten BEI';
      var price = Number(r.last_price || r.price || r.close || 0);
      var chg = r.change_pct != null ? Number(r.change_pct) : null;
      var chgHtml = chg != null
        ? '<span class="' + (chg >= 0 ? 'ac-pos' : 'ac-neg') + '" style="font-size:0.74rem; margin-left:4px;">(' + (chg >= 0 ? '+' : '') + nfDec.format(chg) + '%)</span>'
        : '';
      var score = r.score != null ? nfDec.format(Number(r.score)) : '-';
      var vol = r.volume_ratio != null ? nfDec.format(Number(r.volume_ratio)) + 'x' : '-';
      var rsi = r.rsi14 != null ? nfDec.format(Number(r.rsi14)) : '-';
      var status = r.signal_age_label || r.status || r.readiness || 'Siap';
      var isSel = selectedPick && (selectedPick.ticker || selectedPick.symbol) === code;
      var badgeCls = String(status).toUpperCase().indexOf('HIST') >= 0 || String(status).toUpperCase().indexOf('ARSIP') >= 0
        ? 'lp-badge-warn' : 'lp-badge-brand';
      return (
        '<tr data-row-idx="' + i + '" class="lp-row-stagger' + (isSel ? ' is-selected' : '') + '" style="--row-i:' + i + '">' +
          '<td><div class="lp-ticker-cell"><span class="lp-ticker-code">' + escapeHtml(code) + '</span><span class="lp-ticker-sub">' + escapeHtml(name) + '</span></div></td>' +
          '<td class="ac-num">' + (price > 0 ? 'Rp ' + nfInt.format(Math.round(price)) + chgHtml : '-') + '</td>' +
          '<td class="ac-num"><strong>' + escapeHtml(score) + '</strong></td>' +
          '<td class="ac-num lp-hide-sm">' + escapeHtml(vol) + '</td>' +
          '<td class="ac-num">' + escapeHtml(rsi) + '</td>' +
          '<td><span class="lp-badge ' + badgeCls + '">' + escapeHtml(status) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('tr[data-row-idx]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        var idx = Number(tr.getAttribute('data-row-idx') || 0);
        var pick = rows[idx];
        if (!pick) return;
        selectedPick = pick;
        activeChartTicker = pick.ticker || pick.symbol || activeChartTicker;
        renderScreenerRows();
        syncPickToCalculator(pick);
        renderPillarBreakdown(pick);
        loadChartPreview(activeChartTicker);
      });
    });
  }

  document.querySelectorAll('[data-horizon]').forEach(function (pill) {
    pill.addEventListener('click', function () {
      activeHorizon = pill.getAttribute('data-horizon') || 'swing';
      document.querySelectorAll('[data-horizon]').forEach(function (p) {
        p.setAttribute('aria-pressed', p === pill ? 'true' : 'false');
      });
      selectedPick = null;
      renderScreenerRows();
      if (selectedPick && (selectedPick.ticker || selectedPick.symbol)) {
        activeChartTicker = selectedPick.ticker || selectedPick.symbol;
        loadChartPreview(activeChartTicker);
      }
    });
  });

  function renderPillarBreakdown(pick) {
    var box = document.getElementById('lpPillarBars');
    var titleEl = document.getElementById('lpPillarDeskTitle');
    if (!box) return;
    var p = pick || (snapshotData && snapshotData.top_picks && snapshotData.top_picks[0]) || null;
    if (!p) {
      box.innerHTML = '<div style="padding:20px; text-align:center; color:var(--ac-ink-3);">Pilih salah satu emiten dari Screener untuk membaca ringkasan indikatornya.</div>';
      return;
    }
    var code = p.ticker || p.symbol || 'BEI';
    var name = p.emiten || '';
    if (titleEl) titleEl.textContent = code + (name ? ' · ' + name : '') + ' (' + (p.holding_label || activeHorizon) + ')';

    var score = Math.max(0, Math.min(100, Number(p.score) || 0));
    var rsi = Math.max(0, Math.min(100, Number(p.rsi14) || 50));
    var volPct = Math.max(5, Math.min(100, Math.round((Number(p.volume_ratio) || 1) * 35)));
    var metrics = [
      ['Skor Komposit 8 Pilar', score, nfDec.format(score) + ' / 100'],
      ['Momentum RSI (14H)', rsi, p.rsi14 != null ? nfDec.format(p.rsi14) : '-'],
      ['Partisipasi Volume 20H', volPct, p.volume_ratio != null ? nfDec.format(p.volume_ratio) + 'x rata-rata' : '-'],
      ['Perubahan Harga 1H', Math.max(8, Math.min(100, 50 + (Number(p.change_pct) || 0) * 6)), p.change_pct != null ? ((Number(p.change_pct) >= 0 ? '+' : '') + nfDec.format(p.change_pct) + '%') : '-']
    ];
    box.innerHTML = metrics.map(function (item, bIdx) {
      return (
        '<div class="lp-bar-row">' +
          '<span class="lp-bar-label">' + escapeHtml(item[0]) + '</span>' +
          '<div class="lp-bar-track"><div class="lp-bar-fill" style="width:' + Math.round(item[1]) + '%;--bar-i:' + bIdx + '"></div></div>' +
          '<span class="ac-num" style="font-weight:700; min-width:94px;">' + escapeHtml(item[2]) + '</span>' +
        '</div>'
      );
    }).join('') +
      '<div style="margin-top:8px; padding:10px 12px; border-radius:var(--r-sm); background:var(--ac-surface-sunken); font-size:var(--ac-fs-xs); color:var(--ac-ink-2);">' +
        'Rincian 8 Pilar penuh (Tren, Bandarmologi, Arus Asing, Fundamental, Likuiditas, R:R) tersedia setelah masuk ke Workspace.' +
      '</div>';
  }

  document.getElementById('lpPillarSyncCalcBtn')?.addEventListener('click', function () {
    syncPickToCalculator(selectedPick);
    document.getElementById('kalkulator-risiko')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Synchronized Chart Context SVG (Both Center Tab + Right Stage Satellite!)
  document.querySelectorAll('[data-chart-ticker]').forEach(function (pill) {
    pill.addEventListener('click', function () {
      var tk = pill.getAttribute('data-chart-ticker') || 'BBCA';
      activeChartTicker = tk;
      document.querySelectorAll('[data-chart-ticker]').forEach(function (p) {
        p.setAttribute('aria-pressed', p === pill ? 'true' : 'false');
      });
      loadChartPreview(tk);
    });
  });

  function renderSatelliteChart(tk, slice, last) {
    var satSvg = document.getElementById('lpHeroSatChartSvg');
    var satTk = document.getElementById('lpSatChartTicker');
    var satPx = document.getElementById('lpSatChartPrice');
    var satDt = document.getElementById('lpSatChartDate');
    if (satTk) satTk.textContent = tk;
    if (satPx) satPx.textContent = formatRp(last.close);
    if (satDt) satDt.textContent = (last.date || last.time || '').slice(0, 10);
    if (!satSvg || !slice.length) return;

    var minP = Infinity, maxP = -Infinity;
    slice.forEach(function (c) {
      if (Number(c.low) < minP) minP = Number(c.low);
      if (Number(c.high) > maxP) maxP = Number(c.high);
    });
    if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) { minP = 0; maxP = 1; }
    var pad = (maxP - minP) * 0.1;
    minP -= pad; maxP += pad;

    var W = 280, H = 124, px = 8, py = 10;
    var pw = W - px * 2, ph = H - py * 2;
    var xAt = function (i) { return px + (i / Math.max(1, slice.length - 1)) * pw; };
    var yAt = function (v) { return py + (1 - (v - minP) / (maxP - minP)) * ph; };

    var pts = slice.map(function (c, i) { return xAt(i).toFixed(1) + ',' + yAt(Number(c.close)).toFixed(1); });
    var areaPts = [px.toFixed(1) + ',' + (H - py).toFixed(1)].concat(pts).concat([(px + pw).toFixed(1) + ',' + (H - py).toFixed(1)]);

    var k = 2 / 15;
    var ema = Number(slice[0].close);
    var emaPts = slice.map(function (c, i) {
      ema = i === 0 ? Number(c.close) : Number(c.close) * k + ema * (1 - k);
      return xAt(i).toFixed(1) + ',' + yAt(ema).toFixed(1);
    });

    satSvg.innerHTML =
      '<polygon fill="color-mix(in srgb, var(--ac-brand) 14%, transparent)" points="' + areaPts.join(' ') + '" />' +
      '<polyline class="lp-ema-line" fill="none" stroke="var(--ac-brand)" stroke-width="2" points="' + pts.join(' ') + '" />' +
      '<polyline fill="none" stroke="var(--ac-accent-gold)" stroke-width="1.3" stroke-dasharray="3 3" points="' + emaPts.join(' ') + '" />' +
      '<circle class="lp-sat-beacon-ring" cx="' + xAt(slice.length - 1).toFixed(1) + '" cy="' + yAt(Number(last.close)).toFixed(1) + '" r="6" fill="none" stroke="var(--ac-accent-gold)" stroke-width="1.6" />' +
      '<circle cx="' + xAt(slice.length - 1).toFixed(1) + '" cy="' + yAt(Number(last.close)).toFixed(1) + '" r="3.5" fill="var(--ac-accent-gold)" />';
  }

  function loadChartPreview(ticker) {
    var tk = String(ticker || 'BBCA').toUpperCase();
    var svg = document.getElementById('lpChartSvg');
    var titleEl = document.getElementById('lpChartTitle');
    var badgeEl = document.getElementById('lpChartCloseBadge');
    var dateEl = document.getElementById('lpChartDateRange');
    var hoverEl = document.getElementById('lpChartHoverReadout');

    fetchJson('/api/chart?ticker=' + encodeURIComponent(tk)).then(function (res) {
      var candles = (res.ok && res.data && (res.data.candles || res.data.ohlcv || res.data.data)) || [];
      if (!Array.isArray(candles) || !candles.length) {
        if (svg) svg.innerHTML = '<text x="320" y="124" text-anchor="middle" fill="var(--ac-ink-3)" font-size="13">Data chart untuk ' + escapeHtml(tk) + ' tidak tersedia.</text>';
        return;
      }
      var slice = candles.slice(-45);
      var last = slice[slice.length - 1];
      renderSatelliteChart(tk, slice.slice(-30), last);

      if (!svg) return;
      if (titleEl) titleEl.textContent = tk + ((res.data && res.data.name) ? ' · ' + res.data.name : ' · Emiten BEI');
      if (badgeEl) badgeEl.textContent = 'Close ' + formatRp(last.close);
      if (dateEl) dateEl.textContent = (slice[0].date || slice[0].time || '').slice(0, 10) + ' -> ' + (last.date || last.time || '').slice(0, 10);

      var minP = Infinity, maxP = -Infinity;
      slice.forEach(function (c) {
        if (Number(c.low) < minP) minP = Number(c.low);
        if (Number(c.high) > maxP) maxP = Number(c.high);
      });
      if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) { minP = 0; maxP = 1; }
      var pad = (maxP - minP) * 0.08;
      minP -= pad; maxP += pad;

      var W = 640, H = 248, pxL = 16, pxR = 54, pyT = 16, pyB = 22;
      var plotW = W - pxL - pxR;
      var plotH = H - pyT - pyB;
      var xAt = function (i) { return pxL + (i + 0.5) * (plotW / slice.length); };
      var yAt = function (p) { return pyT + (1 - (p - minP) / (maxP - minP)) * plotH; };
      var barW = Math.max(3, Math.floor((plotW / slice.length) * 0.62));

      var emaPts = [];
      var k = 2 / 21;
      var ema = Number(slice[0].close);
      slice.forEach(function (c, i) {
        ema = i === 0 ? Number(c.close) : Number(c.close) * k + ema * (1 - k);
        emaPts.push(xAt(i).toFixed(1) + ',' + yAt(ema).toFixed(1));
      });

      var gridHtml = [0.2, 0.5, 0.8].map(function (ratio) {
        var val = maxP - ratio * (maxP - minP);
        var y = (pyT + ratio * plotH).toFixed(1);
        return '<line x1="' + pxL + '" y1="' + y + '" x2="' + (W - pxR) + '" y2="' + y + '" stroke="var(--ac-border-hairline)" stroke-dasharray="3 4" />' +
          '<text x="' + (W - pxR + 6) + '" y="' + (Number(y) + 4) + '" fill="var(--ac-ink-3)" font-size="10" font-family="var(--ac-font-mono)">' + nfInt.format(Math.round(val)) + '</text>';
      }).join('');

      var candlesHtml = slice.map(function (c, i) {
        var x = xAt(i);
        var o = Number(c.open), cl = Number(c.close), hi = Number(c.high), lo = Number(c.low);
        var up = cl >= o;
        var col = up ? 'var(--ac-pos)' : 'var(--ac-neg)';
        var yH = yAt(hi), yL = yAt(lo), yTop = yAt(Math.max(o, cl)), yBot = yAt(Math.min(o, cl));
        var h = Math.max(1.5, yBot - yTop);
        return '<g class="lp-c-item" data-idx="' + i + '" style="--candle-i:' + i + '">' +
          '<line x1="' + x.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1.3"/>' +
          '<rect x="' + (x - barW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW + '" height="' + h.toFixed(1) + '" fill="' + col + '" rx="1"/>' +
        '</g>';
      }).join('');

      svg.innerHTML = gridHtml +
        '<polyline class="lp-ema-line" fill="none" stroke="var(--ac-accent-gold)" stroke-width="1.8" points="' + emaPts.join(' ') + '" />' +
        candlesHtml;

      svg.querySelectorAll('.lp-c-item').forEach(function (g) {
        g.addEventListener('mouseenter', function () {
          var c = slice[Number(g.getAttribute('data-idx') || 0)];
          if (!c || !hoverEl) return;
          hoverEl.textContent = (c.date || c.time || '').slice(0, 10) +
            ' | O: ' + nfInt.format(Math.round(c.open)) +
            ' H: ' + nfInt.format(Math.round(c.high)) +
            ' L: ' + nfInt.format(Math.round(c.low)) +
            ' C: ' + nfInt.format(Math.round(c.close));
        });
      });
    });
  }

  // Napas Sektor (/api/sektor -> BOTH Center Desk Panel + Left Hero Satellite!)
  function loadSectors() {
    var box = document.getElementById('lpSectorList');
    var countEl = document.getElementById('lpSectorBreadthCount');
    var satBox = document.getElementById('lpSatSectorRows');
    var satTag = document.getElementById('lpSatSectorTag');

    fetchJson('/api/sektor').then(function (res) {
      sectorLoaded = true;
      var sectors = (res.ok && res.data && (res.data.groups || res.data.sectors || res.data.data)) || [];
      if (!Array.isArray(sectors) || !sectors.length) {
        if (box) box.innerHTML = '<div style="padding:20px; text-align:center; color:var(--ac-ink-3);">Ringkasan sektor tidak tersedia.</div>';
        if (satBox) satBox.innerHTML = '<div class="lp-sat-empty">Data sektor belum tersedia.</div>';
        return;
      }
      if (countEl) countEl.textContent = sectors.length + ' kelompok BEI';
      if (satTag) satTag.textContent = sectors.length + ' sektor';

      if (satBox) {
        satBox.innerHTML = sectors.slice(0, 4).map(function (s, sIdx) {
          var name = s.group_name || s.sector || s.name || s.group_code || '-';
          var chg = s.avg_change_pct != null ? Number(s.avg_change_pct) : null;
          var clamped = Math.max(10, Math.min(100, Math.round(50 + (chg || 0) * 8)));
          var ret = chg != null ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-';
          return '<div class="lp-sat-sec-row">' +
            '<span class="lp-sat-sec-name">' + escapeHtml(name) + '</span>' +
            '<span class="ac-num ' + (chg >= 0 ? 'ac-pos' : 'ac-neg') + '" style="font-weight:700;">' + escapeHtml(ret) + '</span>' +
            '<div class="lp-sat-sec-bar-track"><div class="lp-sat-sec-bar-fill" style="width:' + clamped + '%;animation-delay:' + (sIdx * 70) + 'ms"></div></div>' +
          '</div>';
        }).join('');
      }

      if (box) {
        box.innerHTML = sectors.slice(0, 7).map(function (s, sIdx) {
          var name = s.group_name || s.sector || s.name || s.group_code || '-';
          var chg = s.avg_change_pct != null ? Number(s.avg_change_pct) : null;
          var clamped = Math.max(8, Math.min(100, Math.round(50 + (chg || 0) * 8)));
          var ret = chg != null ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-';
          var topBadge = s.top_ticker ? (' · ' + s.top_ticker) : '';
          return (
            '<div class="lp-bar-row">' +
              '<span class="lp-bar-label">' + escapeHtml(name + topBadge) + '</span>' +
              '<div class="lp-bar-track"><div class="lp-bar-fill" style="width:' + clamped + '%;--bar-i:' + sIdx + '"></div></div>' +
              '<span class="ac-num ' + (chg >= 0 ? 'ac-pos' : 'ac-neg') + '" style="font-weight:700;">' + escapeHtml(ret) + '</span>' +
            '</div>'
          );
        }).join('');
      }
    });
  }

  // Position Sizing Calculator + R:R Bar
  var prevNumericOut = { lots: 0, val: 0, risk: 0 };
  function animateNumberText(el, key, targetVal, formatter) {
    if (!el) return;
    var startVal = Number(prevNumericOut[key]) || 0;
    prevNumericOut[key] = targetVal;
    if (isMotionReduced() || Math.abs(targetVal - startVal) < 1) {
      el.textContent = formatter(targetVal);
      return;
    }
    var t0 = performance.now();
    var dur = 210;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var cur = startVal + (targetVal - startVal) * eased;
      el.textContent = formatter(cur);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = formatter(targetVal);
    }
    requestAnimationFrame(frame);
  }

  function recalcSizing() {
    if (!window.ACSizing || typeof window.ACSizing.computePostCostSizing !== 'function') return;
    var modalIdr = Number(document.getElementById('calcModal')?.value || 0);
    var riskPct = Number(document.getElementById('calcRiskPct')?.value || 1);
    var entryPrice = Number(document.getElementById('calcEntry')?.value || 0);
    var stopLossPrice = Number(document.getElementById('calcSl')?.value || 0);
    var takeProfitPrice = Number(document.getElementById('calcTp')?.value || 0);
    var isFca = document.getElementById('calcBoard')?.value === 'fca';
    var buyFeePct = Number(document.getElementById('calcBuyFee')?.value || 0.15);
    var sellFeePct = Number(document.getElementById('calcSellFee')?.value || 0.25);

    var out = window.ACSizing.computePostCostSizing({
      modalIdr: modalIdr,
      riskPct: riskPct,
      entryPrice: entryPrice,
      stopLossPrice: stopLossPrice,
      takeProfitPrice: takeProfitPrice,
      isFca: isFca,
      buyFeePct: buyFeePct,
      sellFeePct: sellFeePct
    });

    var lotsEl = document.getElementById('calcOutLots');
    var valEl = document.getElementById('calcOutValue');
    var riskEl = document.getElementById('calcOutRiskIdr');
    var rrEl = document.getElementById('calcOutRr');
    var constraintEl = document.getElementById('calcConstraintBadge');
    var caveatEl = document.getElementById('calcCaveatBox');
    var riskSeg = document.getElementById('lpRrRiskSeg');
    var rewardSeg = document.getElementById('lpRrRewardSeg');

    if (!out.valid) {
      if (lotsEl) lotsEl.textContent = '-';
      if (valEl) valEl.textContent = '-';
      if (riskEl) riskEl.textContent = '-';
      if (rrEl) rrEl.textContent = '-';
      if (constraintEl) constraintEl.textContent = 'Periksa Input';
      if (caveatEl) caveatEl.textContent = out.reason || 'Input belum valid.';
      return;
    }

    animateNumberText(lotsEl, 'lots', out.recommendedLots, function (v) { return nfInt.format(Math.round(v)) + ' Lot'; });
    animateNumberText(valEl, 'val', out.estimatedBuyValueIdr, function (v) { return formatRp(v); });
    animateNumberText(riskEl, 'risk', out.estimatedStopLossRiskIdr, function (v) { return formatRp(v); });

    if (rrEl) rrEl.textContent = out.rrNet != null ? ('1 : ' + nfDec.format(out.rrNet)) : '-';
    if (constraintEl) constraintEl.textContent = out.constraint || 'Budget Risiko';
    if (riskSeg && rewardSeg && out.rrNet != null && out.rrNet > 0) {
      var rPct = Math.max(15, Math.min(75, Math.round((1 / (1 + out.rrNet)) * 100)));
      riskSeg.style.width = rPct + '%';
      rewardSeg.style.width = (100 - rPct) + '%';
    }
    document.getElementById('calcOutExecEntry').textContent = formatRp(out.entryExecPx) + ' (Net ' + formatRp(out.entryAfterFee) + ')';
    document.getElementById('calcOutExecSl').textContent = formatRp(out.slExecPx) + ' (Net ' + formatRp(out.slAfterFee) + ')';
    document.getElementById('calcOutRiskShare').textContent = formatRp(out.riskPerShareNet);
    document.getElementById('calcOutBudget').textContent = formatRp(out.nominalRiskBudgetIdr);
    document.getElementById('calcOutRiskPctLabel').textContent = riskPct + '%';
    if (caveatEl) caveatEl.textContent = out.riskCaveat;
  }

  function syncPickToCalculator(pick) {
    if (!pick) return;
    var entry = Number(pick.entry || pick.last_price || pick.price || pick.close || 0);
    if (entry <= 0) return;
    var sl = Number(pick.sl || pick.stopLoss || Math.round(entry * 0.96));
    var tp = Number(pick.tp || pick.takeProfit || Math.round(entry * 1.09));
    document.getElementById('calcEntry').value = Math.round(entry);
    document.getElementById('calcSl').value = Math.round(sl);
    document.getElementById('calcTp').value = Math.round(tp);
    var lbl = document.getElementById('calcScenarioLabel');
    if (lbl) lbl.textContent = 'Skenario Aktif: ' + (pick.ticker || pick.symbol || 'Emiten BEI');
    recalcSizing();
  }

  document.getElementById('lpCalcForm')?.addEventListener('input', recalcSizing);
  document.getElementById('lpCalcForm')?.addEventListener('change', recalcSizing);
  document.querySelectorAll('.lp-preset-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.getElementById('calcEntry').value = btn.getAttribute('data-preset-entry');
      document.getElementById('calcSl').value = btn.getAttribute('data-preset-sl');
      document.getElementById('calcTp').value = btn.getAttribute('data-preset-tp');
      var lbl = document.getElementById('calcScenarioLabel');
      if (lbl) lbl.textContent = 'Skenario Aktif: ' + (btn.getAttribute('data-preset-ticker') || 'BEI');
      recalcSizing();
      var outCard = document.getElementById('lpCalcOutputCard');
      if (outCard && !isMotionReduced()) {
        outCard.classList.remove('is-recalced');
        void outCard.offsetWidth;
        outCard.classList.add('is-recalced');
      }
    });
  });

  // Protected Chart Workstation CTA Auth Gate
  function navigateProtectedFromLanding(routeHash, tickerCode) {
    var tk = tickerCode ? String(tickerCode).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    var targetUrl = '/app' + (tk ? ('?ticker=' + encodeURIComponent(tk)) : '') + '#' + String(routeHash || 'analisis-saham');
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    fetch('/api/reset-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'session-status' }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, data: d }; });
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      if (res.ok && res.data && res.data.success === true) {
        if (res.data.isApproved === false || res.data.approval_status === 'pending') {
          window.location.href = '/masuk?status=pending&next=' + encodeURIComponent(targetUrl);
        } else {
          window.location.href = targetUrl;
        }
      } else {
        window.location.href = '/masuk?next=' + encodeURIComponent(targetUrl);
      }
    }).catch(function () {
      if (timer) clearTimeout(timer);
      window.location.href = '/masuk?next=' + encodeURIComponent(targetUrl);
    });
  }

  document.getElementById('lpOpenFullChartBtn')?.addEventListener('click', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    var pickTicker = activeChartTicker || (selectedPick && (selectedPick.ticker || selectedPick.symbol)) || 'BBCA';
    navigateProtectedFromLanding('analisis-saham', pickTicker);
  });

  // Boot Real Data Immediately
  recalcSizing();
  loadSectors();
  loadChartPreview(activeChartTicker);
  Promise.all([
    fetchJson('/api/landing-snapshot'),
    fetchJson('/api/market/eod-status')
  ]).then(function (results) {
    var snapRes = results[0];
    var eodRes = results[1];
    if (snapRes.ok && snapRes.data) {
      snapshotData = snapRes.data.snapshot || snapRes.data;
      var uCount = (snapshotData.horizons && snapshotData.horizons.swing && snapshotData.horizons.swing.universe_count) ||
        snapshotData.universeCount || snapshotData.totalSymbols ||
        (snapshotData.top_picks && snapshotData.top_picks.length);
      var countEl = document.getElementById('lpUniverseCountVal');
      if (countEl && uCount) countEl.textContent = nfInt.format(Number(uCount)) + ' emiten';
      latestObsMeta.uCount = uCount ? Number(uCount) : null;
      if (activeObsIdx === 0) setActiveObservatory(0, false);
      renderScreenerRows();
      renderPillarBreakdown(selectedPick);
      if (selectedPick && (selectedPick.ticker || selectedPick.symbol)) {
        activeChartTicker = selectedPick.ticker || selectedPick.symbol;
        loadChartPreview(activeChartTicker);
      }
    }
    var eod = (eodRes.ok && eodRes.data) || {};
    var eodDateEl = document.getElementById('lpEodDateVal');
    var freshEl = document.getElementById('lpDataFreshnessVal');
    var ctxTagEl = document.getElementById('lpDeskContextTag');
    var footLeftEl = document.getElementById('lpDeskFooterLeft');
    var eodDate = eod.canonical_eod_at || eod.data_as_of || (snapshotData && snapshotData.trade_date) || '-';
    if (eodDateEl) eodDateEl.textContent = String(eodDate).slice(0, 10);
    var statusText = (snapshotData && snapshotData.is_historical_snapshot) ? 'Arsip Historis' : 'EOD Terverifikasi';
    if (freshEl) freshEl.textContent = statusText;
    if (ctxTagEl) ctxTagEl.textContent = 'EOD ' + String(eodDate).slice(0, 10);
    if (footLeftEl && snapshotData && snapshotData.trade_date) {
      footLeftEl.textContent = 'Tanggal Sinyal: ' + String(snapshotData.trade_date).slice(0, 10) + ' · ' + statusText;
    }
  });
})();
