const mongoose = require('mongoose');
const itemSchema = new mongoose.Schema({
  menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  qty: { type: Number, required: true, min: 1 },
  instructions: { type: String, default: '' },
  kotStatus: { type: String, enum: ['pending', 'preparing', 'ready', 'served'], default: 'pending' }
});
const schema = new mongoose.Schema({
  table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  items: [itemSchema],
  notes: { type: String, default: '' },
  courseSequence: [{ type: String }],
  status: { type: String, enum: ['open', 'billed', 'paid', 'cancelled'], default: 'open' },
  waiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subtotal: { type: Number, required: true, min: 0 }
}, { timestamps: true });
schema.index({ table: 1, status: 1 });
schema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('Order', schema);
