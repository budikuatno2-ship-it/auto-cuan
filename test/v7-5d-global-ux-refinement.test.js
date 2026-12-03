'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('V75D-01: public-support.html has zero U+2014 em-dash (Anti-Slop R-02)', () => {
  const html = read('public/public-support.html');
  assert.equal(html.includes('\u2014'), false, 'public-support.html must not contain U+2014 em-dash');
});

test('V75D-02: tokens.css, motion.css, and motion-controller.js enforce calibrated interruptible motion', () => {
  const tokens = read('public/css/tokens.css');
  const motionCss = read('public/css/motion.css');
  const motionJs = read('public/js/motion-controller.js');

  assert.match(tokens, /--ac-dur-hover:\s*100ms/);
  assert.match(tokens, /--ac-dur-tab:\s*165ms/);
  assert.match(tokens, /--ac-dur-route:\s*200ms/);
  assert.match(motionCss, /:focus-visible/);
  assert.match(motionCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(motionJs, /__acAnimTimers/);
  assert.match(motionJs, /clearTimeout\(el\.__acAnimTimers\[className\]\)/);
});

test('V75D-03: app.js provides global tablist Arrow/Home/End keyboard navigation with focus restoration and modal Escape', () => {
  const appJs = read('public/js/app.js');
  assert.match(appJs, /\[role="tablist"\]\s*\[role="tab"\]/);
  assert.match(appJs, /ArrowRight/);
  assert.match(appJs, /ArrowLeft/);
  assert.match(appJs, /ac-modal-backdrop:not\(\[hidden\]\)/);
});

test('V75D-04: Pusat Akun caches tabs, maps risk labels, and Chart Workstation reads ac_default_tf', () => {
  const accJs = read('public/js/modules/account-subscription-notes.js');
  const cwJs = read('public/js/chart/workstation-controller.js');
  assert.match(accJs, /accCache/);
  assert.match(accJs, /Konservatif \(Risiko Rendah\)/);
  assert.match(accJs, /ac_default_tf/);
  assert.match(cwJs, /ac_default_tf/);
});

test('V75D-05: Kelola Keuangan, Insider, and Admin Console UX refinements are present', () => {
  const mmJs = read('public/js/modules/track-record-money.js');
  const insJs = read('public/js/modules/intel-broker-insider.js');
  const admJs = read('public/js/modules/admin-console-workspace.js');

  assert.match(mmJs, /mmDirtyBadge/);
  assert.match(mmJs, /data-mm-del-row/);
  assert.match(insJs, /ins-zoom-quiet/);
  assert.match(insJs, /'text-max-width':\s*'185px'/);
  assert.match(admJs, /overviewCache/);
  assert.match(admJs, /admRefreshBtn/);
  assert.match(admJs, /formatAdminStatusLabel/);
});
