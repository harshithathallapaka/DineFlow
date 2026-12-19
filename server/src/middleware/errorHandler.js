const { nodeEnv } = require('../config/env');

module.exports = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = err.statusCode || 500;
  let message = status === 500 ? 'Internal server error.' : err.message;
  let errors = err.errors;
  if (err.name === 'ValidationError') {
    status = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors).map((item) => ({ field: item.path, message: item.message }));
  } else if (err.code === 11000) {
    status = 409;
    message = 'A record with that value already exists.';
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid identifier.';
  }
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
    ...(nodeEnv !== 'production' && status === 500 ? { detail: err.message } : {})
  });
};
