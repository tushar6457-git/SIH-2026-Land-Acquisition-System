const config = require('../config/env');
const AppError = require('../utils/AppError');

function mapPostgresError(err) {
  if (!err || !err.code) return null;
  switch (err.code) {
    case '23505':
      return { statusCode: 409, code: 'CONFLICT_DUPLICATE', message: 'A record with this unique identifier already exists.' };
    case '23503':
      return { statusCode: 400, code: 'REFERENCE_CONSTRAINT', message: 'Referenced record does not exist or is in use.' };
    case '23514':
      return { statusCode: 400, code: 'CHECK_VIOLATION', message: 'Submitted data violates an integrity constraint.' };
    case '22P02':
      return { statusCode: 400, code: 'INVALID_INPUT_SYNTAX', message: 'Invalid identifier or value syntax.' };
    case '55000':
      return { statusCode: 409, code: 'IMMUTABLE_RECORD', message: 'This record is append-only or immutable and cannot be modified or deleted.' };
    case 'ECONNREFUSED':
    case 'ETIMEDOUT':
    case '57P03':
      return { statusCode: 503, code: 'DB_UNAVAILABLE', message: 'Database service is currently unavailable.' };
    default:
      return null;
  }
}

function apiNotFoundHandler(req, res, next) {
  next(new AppError(`API route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected error occurred';
  let details = err.details;

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload in request body';
  } else if (!err.isOperational) {
    const mapped = mapPostgresError(err);
    if (mapped) {
      statusCode = mapped.statusCode;
      code = mapped.code;
      message = mapped.message;
    }
  }

  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl} [${req.requestId || 'no-id'}]:`, err.code || err.name);
    if (config.nodeEnv === 'production' || !err.isOperational) {
      message = 'Internal server error';
    }
  }

  const errorBody = {
    code,
    message,
    ...(details ? { details } : {}),
    ...(req.requestId ? { requestId: req.requestId } : {})
  };

  res.status(statusCode).json({
    success: false,
    error: errorBody
  });
}

module.exports = {
  apiNotFoundHandler,
  errorHandler
};
