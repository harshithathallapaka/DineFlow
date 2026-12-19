const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { jwtSecret } = require('../config/env');

const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' });
const publicUser = (user) => ({
  id: user.id || String(user._id),
  name: user.name,
  email: user.email,
  phone: user.phone || '',
  role: user.role
});

async function register(req, res) {
  const email = req.body.email.toLowerCase().trim();
  const existing = await User.findOne({ email }).select('_id').lean();
  if (existing) throw new ApiError(409, 'An account with this email already exists.');
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    name: req.body.name.trim(),
    email,
    phone: (req.body.phone || '').trim(),
    passwordHash,
    role: 'customer',
    isActive: true
  });
  const token = signToken(user);
  res.status(201).json({
    success: true,
    data: { token, user: publicUser(user) },
    message: 'Welcome to Rasoi Royale.'
  });
}

async function login(req, res) {
  const user = await User.findOne({ email: req.body.email.toLowerCase(), isActive: true }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new ApiError(401, 'Email or password is incorrect.');
  const token = signToken(user);
  res.json({ success: true, data: { token, user: publicUser(user) }, message: 'Signed in.' });
}

function me(req, res) {
  res.json({ success: true, data: { user: publicUser(req.user) } });
}

async function updateMe(req, res) {
  const updates = {
    name: req.body.name.trim(),
    ...(req.body.phone !== undefined ? { phone: req.body.phone.trim() } : {})
  };
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true })
    .select('_id name email phone role isActive');
  if (!user) throw new ApiError(404, 'Account not found.');
  res.json({ success: true, data: { user: publicUser(user) }, message: 'Profile updated.' });
}

module.exports = { register, login, me, updateMe };
