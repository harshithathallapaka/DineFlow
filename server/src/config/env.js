const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const localClientOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174'
];
const defaults = {
  PORT: '5000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rasoi_royale',
  JWT_SECRET: 'dineflow-development-only-secret-change-before-deploying',
  CLIENT_URL: localClientOrigins.join(','),
  FRONTEND_URL: 'http://localhost:5173'
};

function setting(name) {
  const value = process.env[name];
  if (value) return value;
  if (nodeEnv === 'production') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  console.warn(`Missing ${name}; using development default: ${defaults[name]}`);
  return defaults[name];
}

const portValue = setting('PORT');
const port = Number(portValue);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port number.');
}
const jwtSecret = setting('JWT_SECRET');
if (jwtSecret.length < 32 && nodeEnv === 'production') {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}
const clientUrl = process.env.CLIENT_URL || defaults.CLIENT_URL;
if (!process.env.CLIENT_URL) {
  console.warn(`Missing CLIENT_URL; using localhost CORS defaults: ${clientUrl}`);
}
const clientOrigins = [...new Set([
  ...localClientOrigins,
  ...clientUrl.split(',').map((origin) => origin.trim()).filter(Boolean)
])];

module.exports = {
  nodeEnv,
  port,
  mongoUri: setting('MONGODB_URI'),
  jwtSecret,
  clientUrl,
  clientOrigins,
  frontendUrl: setting('FRONTEND_URL'),
  paymentGatewayMode: process.env.PAYMENT_GATEWAY_MODE === 'live' ? 'live' : 'demo'
};
