function calcBill({ subtotal, serviceChargePct = 0, discount = { type: 'flat', value: 0 } }) {
  if (!Number.isFinite(subtotal) || subtotal < 0) throw new TypeError('subtotal must be a non-negative number');
  if (!Number.isFinite(serviceChargePct) || serviceChargePct < 0) throw new TypeError('serviceChargePct must be non-negative');
  const discountValue = discount && Number(discount.value);
  if (!discount || !['flat', 'percent'].includes(discount.type) || !Number.isFinite(discountValue) || discountValue < 0) {
    throw new TypeError('discount must have type flat or percent and a non-negative value');
  }
  const discountAmount = Math.min(subtotal, discount.type === 'percent' ? subtotal * Math.min(discountValue, 100) / 100 : discountValue);
  const discounted = subtotal - discountAmount;
  const serviceAmount = discounted * serviceChargePct / 100;
  const taxable = discounted + serviceAmount;
  const cgst = taxable * 0.025;
  const sgst = taxable * 0.025;
  const beforeRound = taxable + cgst + sgst;
  const grandTotal = Math.round(beforeRound);
  return {
    subtotal: money(subtotal),
    discount: { type: discount.type, value: discountValue, amount: money(discountAmount) },
    serviceCharge: { pct: serviceChargePct, amount: money(serviceAmount) },
    cgst: money(cgst),
    sgst: money(sgst),
    roundOff: money(grandTotal - beforeRound),
    grandTotal
  };
}

function money(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

module.exports = calcBill;
