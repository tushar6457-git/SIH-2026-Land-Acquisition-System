const path = require('path');
const express = require('express');
const config = require('../config/env');
const AppError = require('../utils/AppError');

const FRONTEND_ROOT = path.resolve(config.frontendDir);
const BLOCKED_STATIC_PATHS = new Set(['/server.js']);

const expressStatic = express.static(FRONTEND_ROOT, {
  dotfiles: 'deny',
  index: 'index.html',
  fallthrough: true
});

/**
 * Safely serves static assets from frontend/ while rejecting path traversal,
 * backslashes, null bytes, and internal Node server scripts.
 */
function safeFrontendStatic(req, res, next) {
  const rawPath = req.path || '/';

  if (rawPath.includes('\0') || rawPath.includes('\\')) {
    return next(new AppError('Invalid file path', 400, 'INVALID_PATH'));
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return next(new AppError('Malformed URL path', 400, 'INVALID_PATH'));
  }

  if (decodedPath.includes('..') || decodedPath.includes('\0') || decodedPath.includes('\\')) {
    return next(new AppError('Forbidden path', 403, 'FORBIDDEN_PATH'));
  }

  const relativePath = decodedPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(FRONTEND_ROOT, relativePath);

  if (
    resolvedPath !== FRONTEND_ROOT &&
    !resolvedPath.startsWith(FRONTEND_ROOT + path.sep)
  ) {
    return next(new AppError('Forbidden path', 403, 'FORBIDDEN_PATH'));
  }

  if (BLOCKED_STATIC_PATHS.has(decodedPath.toLowerCase())) {
    return res.status(404).type('text/plain').send('404 Not Found');
  }

  return expressStatic(req, res, next);
}

module.exports = safeFrontendStatic;
