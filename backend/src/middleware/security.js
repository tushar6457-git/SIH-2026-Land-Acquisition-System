const cors = require('cors');
const helmet = require('helmet');
const config = require('../config/env');

const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      // Preserved frontend/index.html uses onsubmit="return false;" on #proposal-master-form
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  crossOriginEmbedderPolicy: false
});

/**
 * Conservative CORS policy: same-origin by default (no ACAO header emitted for
 * unlisted origins). Cross-origin access requires explicit CORS_ALLOWED_ORIGINS.
 */
const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    if (config.corsAllowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: config.corsAllowedOrigins.length > 0,
  maxAge: 600
});

module.exports = {
  helmetMiddleware,
  corsMiddleware
};
