const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret } = require('../config/env');

module.exports = async (req, res, next) => {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return next();
  try {
    const payload = jwt.verify(header.slice(7), jwtSecret);
    const user = await User.findById(payload.sub).select('_id name email phone role isActive');
    if (user && user.isActive) req.user = user;
  } catch {
    // Public endpoint: ignore stale/invalid tokens and proceed as guest
  }
  next();
};
