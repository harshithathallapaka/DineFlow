const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  unit: { type: String, enum: ['kg', 'L', 'g', 'pcs'], required: true },
  stock: { type: Number, required: true, min: 0 },
  reorderLevel: { type: Number, required: true, min: 0 },
  costPerUnit: { type: Number, required: true, min: 0 }
}, { timestamps: true });
schema.index({ name: 1 }, { unique: true });

module.exports = mongoose.model('InventoryItem', schema);
