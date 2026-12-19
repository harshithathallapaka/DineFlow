const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { jwtSecret } = require('../config/env');

module.exports = asyncHandler(async (req, res, next) => {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) throw new ApiError(401, 'Authentication required.');
  let payload;
  try {
    payload = jwt.verify(header.slice(7), jwtSecret);
  } catch {
    throw new ApiError(401, 'Invalid or expired token.');
  }
  const user = await User.findById(payload.sub).select('_id name email phone role isActive');
  if (!user || !user.isActive) throw new ApiError(401, 'Account is inactive.');
  if (payload.role && payload.role !== user.role) {
    throw new ApiError(401, 'Session role mismatch. Please sign in again.');
  }
  req.user = user;
  next();
});
