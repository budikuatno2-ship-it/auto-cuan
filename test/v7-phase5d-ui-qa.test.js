'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(p));
    else if (/\.(html|css|js)$/i.test(ent.name)) out.push(p);
  }
  return out;
}

test('5D-01: Anti-Slop Delivery Gate enforces zero V7 strings, zero em-dashes, zero pure black, zero CDN leaks across all 39 V7 UI files', () => {
  const uiFiles = [
    path.join(ROOT, 'public', 'landing.html'),
    path.join(ROOT, 'public', 'auth.html'),
    path.join(ROOT, 'public', 'public-support.html'),
    path.join(ROOT, 'public', 'app.html'),
    ...walkFiles(path.join(ROOT, 'public', 'css')),
    ...walkFiles(path.join(ROOT, 'public', 'js'))
  ];
  assert.ok(uiFiles.length >= 35, 'Expected full V7 UI surface inventory');

  const violations = [];
  for (const fp of uiFiles) {
    const rel = path.relative(ROOT, fp).replace(/\\/g, '/');
    const txt = fs.readFileSync(fp, 'utf8');
    if (/\u2014/.test(txt)) violations.push(`${rel}: contains U+2014 em-dash`);
    if (/\bV7\b/.test(txt)) violations.push(`${rel}: contains forbidden V7 literal`);
    if (/#000000\b/i.test(txt)) violations.push(`${rel}: contains pure #000000`);
    if (/fonts\.googleapis\.com|cdn\.tailwindcss\.com|unpkg\.com|cdn\.jsdelivr\.net/i.test(txt)) {
      violations.push(`${rel}: contains external CDN reference`);
    }
  }
  assert.deepEqual(violations, []);
});

test('5D-02: Responsive CSS tokens, reduced-motion media rule, and mobile badge truncation contract', () => {
  const tokens = fs.readFileSync(path.join(ROOT, 'public', 'css', 'tokens.css'), 'utf8');
  const motion = fs.readFileSync(path.join(ROOT, 'public', 'css', 'motion.css'), 'utf8');
  const shell = fs.readFileSync(path.join(ROOT, 'public', 'css', 'app-shell.css'), 'utf8');

  assert.match(tokens, /\[data-theme="dark"\]/);
  assert.match(motion, /prefers-reduced-motion:\s*reduce/);
  assert.match(shell, /@media\s*\(max-width:\s*768px\)/);
  assert.match(shell, /@media\s*\(max-width:\s*420px\)/);
  assert.match(shell, /#sessionUserBadge\s*\{[^}]*display:\s*inline-block;[^}]*text-overflow:\s*ellipsis;/s);
});
