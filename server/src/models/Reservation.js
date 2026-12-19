const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  notes: { type: String, trim: true, default: '' },
  date: { type: Date, required: true },
  slot: { type: String, required: true },
  partySize: { type: Number, required: true, min: 1 },
  table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['confirmed', 'cancelled', 'completed', 'no_show'], default: 'confirmed' }
}, { timestamps: true });
schema.index(
  { table: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' } }
);
schema.index({ date: 1, status: 1 });
schema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('Reservation', schema);
