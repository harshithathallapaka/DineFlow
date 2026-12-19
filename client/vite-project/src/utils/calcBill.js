export function calcBill({ subtotal, serviceChargePct = 0, discount = { type: 'flat', value: 0 } }) {
  const subtotalValue = Number(subtotal)
  const discountValue = Number(discount.value)
  if (!Number.isFinite(subtotalValue) || subtotalValue < 0 || !Number.isFinite(discountValue) || discountValue < 0) {
    throw new TypeError('Subtotal and discount must be non-negative numbers.')
  }
  const discountAmount = Math.min(subtotalValue, discount.type === 'percent' ? subtotalValue * Math.min(discountValue, 100) / 100 : discountValue)
  const discountedSubtotal = subtotalValue - discountAmount
  const serviceCharge = discountedSubtotal * serviceChargePct / 100
  const cgst = (discountedSubtotal + serviceCharge) * 0.025
  const sgst = (discountedSubtotal + serviceCharge) * 0.025
  const beforeRound = discountedSubtotal + serviceCharge + cgst + sgst
  const grandTotal = Math.round(beforeRound)
  return {
    subtotal: subtotalValue,
    discount: { type: discount.type, value: discountValue, amount: discountAmount },
    serviceCharge: { pct: serviceChargePct, amount: serviceCharge },
    cgst,
    sgst,
    roundOff: grandTotal - beforeRound,
    grandTotal
  }
}
