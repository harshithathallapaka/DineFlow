const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const OrderRequest = require('../src/models/OrderRequest');

test('order requests require a table, at least one priced item, and a valid status', () => {
  const valid = new OrderRequest({
    table: new mongoose.Types.ObjectId(),
    items: [{
      menuItem: new mongoose.Types.ObjectId(),
      name: 'Paneer Tikka',
      price: 320,
      qty: 2,
      instructions: 'Mild'
    }],
    subtotal: 640,
    status: 'pending',
    accessTokenHash: 'a'.repeat(64)
  });
  assert.equal(valid.validateSync(), undefined);

  const invalid = new OrderRequest({
    table: new mongoose.Types.ObjectId(),
    items: [],
    subtotal: 0,
    status: 'processing',
    accessTokenHash: 'b'.repeat(64)
  });
  const validationError = invalid.validateSync();
  assert.ok(validationError.errors.status);
  assert.ok(validationError.errors.items);
});
