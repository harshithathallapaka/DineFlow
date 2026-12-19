const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  zone: { type: String, required: true, trim: true },
  capacity: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['available', 'reserved', 'occupied', 'needs_bill'], default: 'available' },
  currentOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  qrCodeUrl: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Table', schema);
