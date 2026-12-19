const Bill = require('../models/Bill');
const Order = require('../models/Order');
const Table = require('../models/Table');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const calcBill = require('../utils/calcBill');
const { paymentGatewayMode } = require('../config/env');
const { emitTo } = require('../config/socket');

async function createBill({ orderId, serviceChargePct, discount }) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.status !== 'open') throw new ApiError(409, 'Only open orders can be billed.');
  const existingBill = await Bill.findOne({ order: order._id });
  if (existingBill) throw new ApiError(409, 'A bill has already been generated for this order.');
  const amounts = calcBill({ subtotal: order.subtotal, serviceChargePct, discount });
  const bill = await Bill.create({ order: order._id, ...amounts });
  order.status = 'billed';
  await order.save();
  const table = await Table.findById(order.table);
  if (table) {
    table.status = 'needs_bill';
    await table.save();
    emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  }
  if (order.customer) emitTo(`user:${order.customer}`, 'order:updated', { id: String(order._id), status: 'billed', bill });
  return bill;
}

async function createPayment({ billId, method, upiRef, reference }) {
  const existing = await Bill.findById(billId);
  if (!existing) throw new ApiError(404, 'Bill not found.');
  if (existing.status === 'paid') throw new ApiError(409, 'Bill has already been paid.');
  const ref = String(reference || upiRef || '').trim();
  if (method === 'upi' && !ref) throw new ApiError(400, 'UPI reference is required for UPI payments.');

  const bill = await Bill.findOneAndUpdate(
    { _id: billId, status: 'unpaid' },
    { status: 'paid', paidAt: new Date() },
    { new: true }
  );
  if (!bill) throw new ApiError(409, 'Bill has already been paid.');

  const gatewayMode = paymentGatewayMode;
  const paymentStatus = method === 'cash'
    ? 'recorded'
    : gatewayMode === 'live'
      ? 'verified'
      : 'demo_confirmed';

  const payment = await Payment.create({
    bill: bill._id,
    method,
    amount: bill.grandTotal,
    upiRef: method === 'upi' ? ref : '',
    reference: ref,
    gatewayMode,
    paymentStatus
  });
  const order = await Order.findById(bill.order);
  if (order) {
    order.status = 'paid';
    await order.save();
    await Table.findByIdAndUpdate(order.table, { status: 'available', currentOrder: null });
    emitTo('role:waiter', 'table:statusChanged', { id: String(order.table), status: 'available' });
    emitTo('role:admin', 'table:statusChanged', { id: String(order.table), status: 'available' });
    if (order.customer) emitTo(`user:${order.customer}`, 'order:updated', { id: String(order._id), status: 'paid', payment });
  }
  return payment;
}

module.exports = { createBill, createPayment };
