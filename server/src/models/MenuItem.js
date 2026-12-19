const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  foodType: { type: String, enum: ['veg', 'non_veg', 'egg', 'jain'], required: true },
  spiceLevel: { type: Number, min: 0, max: 3, default: 0 },
  prepTimeMin: { type: Number, min: 0, default: 15 },
  station: { type: String, enum: ['tandoor', 'curry', 'biryani_rice', 'chaat', 'dessert', 'beverage', 'bread'], required: true },
  tags: [{ type: String, trim: true }],
  image: { type: String, default: '' },
  isAvailable: { type: Boolean, default: true },
  isBestseller: { type: Boolean, default: false }
}, { timestamps: true });
schema.index({ name: 'text', description: 'text' });
schema.index({ category: 1, isAvailable: 1 });

module.exports = mongoose.model('MenuItem', schema);
