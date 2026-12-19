const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  qty: { type: Number, required: true, min: 1 },
  instructions: { type: String, default: '' }
});

const schema = new mongoose.Schema({
  table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  items: { type: [itemSchema], required: true, validate: (items) => items.length > 0 },
  subtotal: { type: Number, required: true, min: 0 },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  rejectionReason: { type: String, default: '' },
  accessTokenHash: { type: String, required: true, select: false }
}, { timestamps: true });

schema.index({ status: 1, createdAt: -1 });
schema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('OrderRequest', schema);
