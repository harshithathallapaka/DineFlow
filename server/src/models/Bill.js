const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  subtotal: { type: Number, required: true },
  discount: { type: Object, default: { type: 'flat', value: 0, amount: 0 } },
  serviceCharge: { type: Object, default: { pct: 0, amount: 0 } },
  cgst: { type: Number, required: true },
  sgst: { type: Number, required: true },
  roundOff: { type: Number, required: true },
  grandTotal: { type: Number, required: true },
  status: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
  paidAt: Date
}, { timestamps: true });

module.exports = mongoose.model('Bill', schema);
