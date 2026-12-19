const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem', required: true },
  type: { type: String, enum: ['in', 'out'], required: true },
  qty: { type: Number, required: true, min: 0.001 },
  reason: { type: String, required: true, trim: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
schema.index({ createdAt: -1 });

module.exports = mongoose.model('StockMovement', schema);
