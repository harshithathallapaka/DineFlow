const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true },
  method: { type: String, enum: ['cash', 'card', 'upi'], required: true },
  amount: { type: Number, required: true, min: 0 },
  upiRef: { type: String, default: '' },
  reference: { type: String, trim: true, default: '' },
  gatewayMode: { type: String, enum: ['demo', 'live'], default: 'demo' },
  paymentStatus: { type: String, enum: ['recorded', 'demo_confirmed', 'verified'], default: 'demo_confirmed' }
}, { timestamps: true });

module.exports = mongoose.model('Payment', schema);
