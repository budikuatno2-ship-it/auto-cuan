'use strict';

/**
 * Auto Cuan Local Development Server Entry Point
 * Used by npm run dev ("node --watch server.js")
 *
 * V7 Route Unification: Rute publik menuju landing.html / auth.html;
 * seluruh rute workspace menuju public/app.html (Auto Cuan V7 Shell).
 */
const quotaManager = require('./lib/quota-manager');
const server = require('./tools/local-dev-server.js');

const SPA_SHELL_ROUTES = [
  '/app',
  '/chart',
  '/dashboard',
  '/screener',
  '/custom-screener',
  '/watchlist',
  '/sektor',
  '/sektor-hot',
  '/catatan',
  '/catatan-admin',
  '/ranking',
  '/financial',
  '/struktur-pasar',
  '/market-structure',
  '/portfolio',
  '/portofolio',
  '/portfolio-command-center',
  '/portfolio-planner',
  '/kelola-keuangan',
  '/money-management',
  '/pattern',
  '/pattern-radar',
  '/review',
  '/analisis',
  '/analisis-saham',
  '/admin',
  '/admin-console',
  '/admin.html',
  '/admin-console.html',
  '/analisis-saham.html',
  '/broksum',
  '/broker-summary',
  '/bandarmologi',
  '/sinyal-intelijen',
  '/broker-hunter',
  '/insider',
  '/pusat-akun',
  '/langganan',
  '/bantuan',
  '/track-record',
  '/trackrecord'
];

module.exports = {
  server,
  quotaManager,
  SPA_SHELL_ROUTES
};
