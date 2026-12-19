const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  kotNumber: { type: Number, required: true },
  items: [{ type: mongoose.Schema.Types.ObjectId }],
  status: { type: String, enum: ['pending', 'preparing', 'ready', 'served'], default: 'pending' },
  pendingAt: { type: Date, default: Date.now },
  preparingAt: Date,
  readyAt: Date,
  servedAt: Date
}, { timestamps: true });
schema.index({ createdAt: -1, kotNumber: 1 });

module.exports = mongoose.model('KOT', schema);
