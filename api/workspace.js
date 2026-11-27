'use strict';

/**
 * Consolidated 4R-B Workspace API Gateway (`api/workspace.js`).
 * Handles rewritten paths for `/api/workspace/*`, `/api/custom-screener/*`, and `/api/chart/*`.
 */

const { handleWorkspaceRequest } = require('../lib/workspace-4rb-service');

module.exports = async function handler(req, res) {
  try {
    const parsedUrl = new URL(req.url || '/api/workspace', 'http://localhost');
    const explicitPath = (req.query && req.query.path) || parsedUrl.searchParams.get('path');
    const effectivePath = explicitPath && String(explicitPath).startsWith('/api/')
      ? String(explicitPath)
      : parsedUrl.pathname;
    return await handleWorkspaceRequest(req, res, effectivePath, parsedUrl.searchParams);
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      if (typeof res.setHeader === 'function') res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'INTERNAL_SERVER_ERROR', message: String((err && err.message) || err) }));
    }
  }
};
