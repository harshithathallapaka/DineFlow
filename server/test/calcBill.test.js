const test = require('node:test');
const assert = require('node:assert/strict');
const calcBill = require('../src/utils/calcBill');

test('calculates discount, service charge, split GST, and whole-rupee rounding', () => {
  const result = calcBill({ subtotal: 1000, discount: { type: 'percent', value: 10 }, serviceChargePct: 5 });
  assert.deepEqual(result, {
    subtotal: 1000,
    discount: { type: 'percent', value: 10, amount: 100 },
    serviceCharge: { pct: 5, amount: 45 },
    cgst: 23.63,
    sgst: 23.63,
    roundOff: -0.25,
    grandTotal: 992
  });
});

test('caps flat discount at the subtotal and rounds to the nearest rupee', () => {
  const result = calcBill({ subtotal: 80.4, discount: { type: 'flat', value: 200 } });
  assert.equal(result.discount.amount, 80.4);
  assert.equal(result.grandTotal, 0);
  assert.equal(result.roundOff, 0);
});

test('rejects invalid bill inputs rather than returning a misleading total', () => {
  assert.throws(() => calcBill({ subtotal: -1 }), /subtotal/);
  assert.throws(() => calcBill({ subtotal: 20, discount: { type: 'percent', value: -2 } }), /discount/);
});
