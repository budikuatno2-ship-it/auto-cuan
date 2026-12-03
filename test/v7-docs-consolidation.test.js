'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const DOCS_DESIGN = path.join(ROOT, 'docs', 'design');
const DEPLOY_DIR = 'D:\\AUTO_CUAN_V7_PLANNING\\V7_FINAL_DEPLOYMENT';

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

test('V7-DOCS-01: Reference catalog covers 100% of #001..#105 and post-105 P106..P114 with required metadata', () => {
  const cat = read('docs/design/V7_REFERENCE_CATALOG.md');
  for (let i = 1; i <= 105; i++) {
    const tag = '#### #' + String(i).padStart(3, '0') + ' ';
    assert.ok(cat.includes(tag), `Missing catalog reference ${tag}`);
  }
  for (let p = 106; p <= 114; p++) {
    assert.ok(cat.includes(`#### #P${p} `), `Missing post-105 reference #P${p}`);
  }
  assert.match(cat, /KaleksananBarqi\/trawangan/);
  assert.match(cat, /D:\\trawangan-main/);
  assert.match(cat, /@electric-sql\/pglite/);
  assert.match(cat, /motiondivision\/motion/);
});

test('V7-DOCS-02: Decision matrix and design history preserve all 369+ canonical decisions', () => {
  const mat = read('docs/design/V7_REFERENCE_DECISION_MATRIX.md');
  const hist = read('docs/design/V7_DESIGN_DECISION_HISTORY.md');
  const ids = new Set(hist.match(/DS-[A-Z0-9]+-\d+/g) || []);
  assert.ok(ids.size >= 369, `Expected >= 369 unique DS-* IDs, got ${ids.size}`);
  for (let i = 1; i <= 51; i++) {
    const id = 'DS-P6-' + String(i).padStart(3, '0');
    assert.ok(ids.has(id), `Missing Phase 6 decision ${id}`);
  }
  assert.match(mat, /\*\*TOTAL\*\*\s*\|\s*\*\*105\*\*/);
  assert.match(mat, /AGPL-3\.0/);
  assert.match(mat, /TradeX-chart/);
});

test('V7-DOCS-03: Consolidated DESIGN.md and docs/design markdown links resolve cleanly and zero secrets leak', () => {
  const targets = [
    'DESIGN.md',
    'docs/design/V7_REFERENCE_CATALOG.md',
    'docs/design/V7_REFERENCE_DECISION_MATRIX.md',
    'docs/design/V7_DESIGN_DECISION_HISTORY.md',
    'docs/design/V7_FEATURE_SPECIFICATION.md',
    'docs/design/V7_MOTION_SPECIFICATION.md',
    'docs/design/V7_IMPLEMENTATION_TRACEABILITY.md'
  ];
  const secretRegex = /(AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}|postgresql:\/\/[^:\s]+:[^@\s]+@)/;

  for (const rel of targets) {
    const abs = path.join(ROOT, rel);
    const txt = fs.readFileSync(abs, 'utf8');
    assert.equal(secretRegex.test(txt), false, `Potential secret pattern detected in ${rel}`);
    const dir = path.dirname(abs);
    const linkMatches = txt.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)\s]+)?\)/g);
    for (const m of linkMatches) {
      const href = m[1];
      if (/^(https?:|file:|mailto:|conversation:)/i.test(href)) continue;
      const resolved = path.resolve(dir, href);
      assert.ok(fs.existsSync(resolved), `Broken relative link "${href}" inside ${rel} -> ${resolved}`);
    }
  }
});

test('V7-DOCS-04: Immutable V7 baseline DESIGN.md lock preserved and candidate V7.5 decisions synchronized', () => {
  if (!fs.existsSync(DEPLOY_DIR)) return;
  const repoDesignText = read('DESIGN.md');
  const deployDesignBuf = fs.readFileSync(path.join(DEPLOY_DIR, 'DESIGN.md'));
  const deployDesignText = deployDesignBuf.toString('utf8');
  const lock = JSON.parse(fs.readFileSync(path.join(DEPLOY_DIR, 'CANONICAL_V7_DESIGN_LOCK.json'), 'utf8'));

  // 1. Immutable V7 baseline copy must remain untouched against lock SHA-256
  assert.equal(sha256(deployDesignBuf), lock.design_md_sha256, 'V7_FINAL_DEPLOYMENT/DESIGN.md immutable lock mismatch');
  const baselineCopy = 'D:\\AUTO_CUAN_V7_5_PLANNING\\00_BASELINE_V7\\DESIGN.md';
  if (fs.existsSync(baselineCopy)) {
    assert.equal(sha256(fs.readFileSync(baselineCopy)), lock.design_md_sha256, '00_BASELINE_V7/DESIGN.md immutable lock mismatch');
  }

  // 2. Candidate DESIGN.md must preserve every canonical V7 decision ID and baseline prefix
  const baselineIds = new Set(deployDesignText.match(/DS-[A-Z0-9]+-\d+/g) || []);
  const candidateIds = new Set(repoDesignText.match(/DS-[A-Z0-9]+-\d+/g) || []);
  for (const id of baselineIds) {
    assert.ok(candidateIds.has(id), `Candidate DESIGN.md dropped baseline decision ${id}`);
  }
  const normalizedDeploy = deployDesignText.replace(/\r\n/g, '\n').trimEnd();
  const normalizedRepo = repoDesignText.replace(/\r\n/g, '\n');
  assert.ok(normalizedRepo.startsWith(normalizedDeploy), 'Candidate DESIGN.md must preserve canonical V7 baseline text cleanly before V7.5 extensions');

  // 3. Every V7.5 decision ID in DESIGN.md must match docs/design/V7_DESIGN_DECISION_HISTORY.md
  const histText = read('docs/design/V7_DESIGN_DECISION_HISTORY.md');
  const repoV75Ids = new Set(repoDesignText.match(/DS-V75[A-Z0-9]*-\d+/g) || []);
  const histV75Ids = new Set(histText.match(/DS-V75[A-Z0-9]*-\d+/g) || []);
  assert.ok(repoV75Ids.size >= 12, `Expected >= 12 V7.5 decisions in DESIGN.md, got ${repoV75Ids.size}`);
  for (const id of repoV75Ids) {
    assert.ok(histV75Ids.has(id), `V7_DESIGN_DECISION_HISTORY.md missing ${id} from DESIGN.md`);
  }
  for (const id of histV75Ids) {
    assert.ok(repoV75Ids.has(id), `DESIGN.md missing ${id} from V7_DESIGN_DECISION_HISTORY.md`);
  }
});
