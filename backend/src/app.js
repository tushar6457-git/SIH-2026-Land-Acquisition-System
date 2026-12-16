const express = require('express');
const config = require('./config/env');
const apiV1Routes = require('./routes');
const requestIdMiddleware = require('./middleware/requestId');
const { helmetMiddleware, corsMiddleware } = require('./middleware/security');
const { apiNotFoundHandler, errorHandler } = require('./middleware/errorHandler');
const safeFrontendStatic = require('./middleware/staticFrontend');

const app = express();

// Hide framework fingerprint
app.disable('x-powered-by');

// Request correlation ID
app.use(requestIdMiddleware);

// Security headers & conservative CORS
app.use(helmetMiddleware);
app.use(corsMiddleware);

// JSON request parsing (skipped automatically for multipart/form-data)
app.use(express.json({ limit: config.jsonBodyLimit }));

// API v1 routes
app.use('/api/v1', apiV1Routes);
app.use('/api', apiNotFoundHandler);

// Safely serve the preserved vanilla frontend
app.use(safeFrontendStatic);

// Fallback 404 for unknown non-API routes
app.use((req, res) => {
  res.status(404).type('text/plain').send('404 Not Found');
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
