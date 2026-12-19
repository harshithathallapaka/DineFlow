const http = require('http');
const net = require('net');
const { execSync } = require('child_process');
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const { configureSocket } = require('./config/socket');
const { port } = require('./config/env');

function findProcessOnPort(targetPort) {
  try {
    if (process.platform === 'win32') {
      const out = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const lines = out.split(/\r?\n/);
      for (const line of lines) {
        const match = line.trim().match(/^TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i);
        if (match && Number(match[1]) === Number(targetPort)) {
          const pid = Number(match[2]);
          let processName = 'unknown';
          try {
            const taskOut = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
            const firstCol = taskOut.split(',')[0];
            if (firstCol && !taskOut.startsWith('INFO:')) processName = firstCol.replace(/^"|"$/g, '');
          } catch { /* ignore tasklist lookup failure */ }
          return { pid, processName };
        }
      }
      return null;
    }
    const pidOut = execSync(`lsof -ti tcp:${targetPort} -sTCP:LISTEN`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const pid = Number(pidOut.split(/\r?\n/)[0]);
    if (!Number.isInteger(pid) || pid <= 0) return null;
    let processName = 'unknown';
    try {
      processName = execSync(`ps -p ${pid} -o comm=`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || 'unknown';
    } catch { /* ignore */ }
    return { pid, processName };
  } catch {
    return null;
  }
}

function isPortOccupied(targetPort) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) return resolve(true);
      return resolve(false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(false));
    });
    tester.listen(targetPort, '0.0.0.0');
  });
}

async function probeDineFlowHealth(targetPort) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`http://127.0.0.1:${targetPort}/api/v1/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.success === true && data.message === 'Server running') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

async function handleOccupiedPort(targetPort) {
  const proc = findProcessOnPort(targetPort);
  const pidText = proc ? `PID ${proc.pid} (${proc.processName})` : 'an active local process';
  const health = await probeDineFlowHealth(targetPort);

  if (health) {
    console.log('');
    console.log('========================================');
    console.log('       DINEFLOW RESTAURANT SYSTEM');
    console.log('========================================');
    console.log(`[INFO] Port ${targetPort} is already active (${pidText})`);
    console.log('[SUCCESS] Healthy DineFlow backend detected - reusing existing instance');
    console.log(health.db === 'connected' ? '[SUCCESS] Database connected (verified)' : '[WARNING] Database disconnected');
    console.log('');
    console.log(`Server URL: http://localhost:${targetPort}`);
    console.log('Status: ALREADY RUNNING');
    console.log('========================================');
    console.log('');
    return 0;
  }

  console.error('');
  console.error('========================================');
  console.error('       DINEFLOW RESTAURANT SYSTEM');
  console.error('========================================');
  console.error(`[ERROR] Port ${targetPort} is already occupied by ${pidText}`);
  console.error('[INFO] That process did not respond as a healthy DineFlow API server.');
  console.error('[INFO] DineFlow will not terminate unrelated processes automatically.');
  console.error(`[ACTION] Free port ${targetPort} or set a different PORT in server/.env before starting.`);
  console.error('========================================');
  console.error('');
  return 1;
}

function printStartupBanner({ targetPort, dbConnected, socketReady }) {
  console.log('');
  console.log('========================================');
  console.log('       DINEFLOW RESTAURANT SYSTEM');
  console.log('========================================');
  console.log('[SUCCESS] Backend server started');
  console.log(`[SUCCESS] Port: ${targetPort}`);
  console.log('[SUCCESS] API server ready');
  console.log(dbConnected ? '[SUCCESS] Database connected' : '[WARNING] Database disconnected (MongoDB unavailable)');
  console.log(socketReady ? '[SUCCESS] Socket.IO ready' : '[ERROR] Socket.IO initialization failed');
  console.log('');
  console.log(`Server URL: http://localhost:${targetPort}`);
  console.log('Status: RUNNING');
  console.log('========================================');
  console.log('');
}

async function start() {
  if (await isPortOccupied(port)) {
    const exitCode = await handleOccupiedPort(port);
    process.exit(exitCode);
  }

  const dbConnected = await connectDB();
  const dbVerified = Boolean(dbConnected) && mongoose.connection.readyState === 1;

  const server = http.createServer(app);
  const io = configureSocket(server);
  const socketVerified = Boolean(io && io.engine);

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[INFO] Received ${signal}. Shutting down DineFlow backend gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error('[WARNING] Forced shutdown after timeout.');
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    try {
      server.closeIdleConnections?.();
      await new Promise((resolve) => {
        if (io) {
          io.close(() => {
            if (server.listening) server.close(() => resolve());
            else resolve();
          });
        } else {
          server.close(() => resolve());
        }
      });
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close(false);
      }
      console.log('[SUCCESS] HTTP server, Socket.IO, and MongoDB closed cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('[ERROR] Error during graceful shutdown:', err.message);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  server.on('error', async (error) => {
    if (error && error.code === 'EADDRINUSE') {
      if (mongoose.connection.readyState !== 0) {
        try { await mongoose.connection.close(false); } catch { /* ignore */ }
      }
      const exitCode = await handleOccupiedPort(port);
      process.exit(exitCode);
    }
    console.error('[ERROR] HTTP server error:', error);
    process.exit(1);
  });

  server.listen(port, '0.0.0.0', () => {
    printStartupBanner({
      targetPort: port,
      dbConnected: dbVerified,
      socketReady: socketVerified
    });
  });
}

start().catch((error) => {
  console.error('Server startup failed:', error);
  process.exitCode = 1;
});
