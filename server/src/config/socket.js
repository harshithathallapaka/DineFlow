const { Server } = require('socket.io');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const OrderRequest = require('../models/OrderRequest');
const { jwtSecret, clientOrigins } = require('./env');

let io;

function configureSocket(server) {
  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || clientOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type']
    }
  });
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next();
      const payload = jwt.verify(token, jwtSecret);
      const user = await User.findById(payload.sub).select('_id role isActive');
      if (!user || !user.isActive) return next(new Error('Staff account is inactive'));
      socket.user = user;
      next();
    } catch (error) {
      next(new Error(error.name === 'JsonWebTokenError' ? 'Invalid authentication token' : error.message));
    }
  });
  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`role:${socket.user.role}`);
      socket.join(`user:${socket.user._id}`);
    }
    socket.on('orderRequest:subscribe', async (requestId, customerToken) => {
      if (typeof requestId !== 'string' || !mongoose.isValidObjectId(requestId) || typeof customerToken !== 'string') return;
      try {
        const request = await OrderRequest.findById(requestId).select('+accessTokenHash');
        if (!request?.accessTokenHash) return;
        const suppliedHash = crypto.createHash('sha256').update(customerToken).digest();
        const savedHash = Buffer.from(request.accessTokenHash, 'hex');
        if (savedHash.length === suppliedHash.length && crypto.timingSafeEqual(savedHash, suppliedHash)) {
          socket.join(`order-request:${requestId}`);
        }
      } catch (error) {
        console.error('Unable to subscribe to customer request updates:', error);
      }
    });
  });
  return io;
}

function emitTo(room, event, payload) {
  if (io) io.to(room).emit(event, payload);
}

module.exports = { configureSocket, emitTo };
