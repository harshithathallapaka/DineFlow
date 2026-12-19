const KOT = require('../models/KOT');
const Order = require('../models/Order');
const Counter = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const { emitTo } = require('../config/socket');

async function createKOT(order, items) {
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: `kot:${dayKey}` },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const kot = await KOT.create({
    order: order._id,
    table: order.table,
    kotNumber: counter.sequence,
    items: items.map((item) => item._id),
    pendingAt: now
  });
  const populated = await kot.populate([
    { path: 'table', select: 'number name zone' },
    { path: 'order', select: 'items notes waiter', populate: { path: 'items.menuItem', select: 'station foodType' } }
  ]);
  emitTo('role:kitchen', 'kot:new', populated);
  return populated;
}

async function updateKOTStatus(id, status) {
  const transitions = { pending: 'preparing', preparing: 'ready', ready: 'served' };
  const kot = await KOT.findById(id);
  if (!kot) throw new ApiError(404, 'Kitchen ticket not found.');
  if (transitions[kot.status] !== status) throw new ApiError(409, 'KOT status must move forward one step at a time.');
  const stamp = { preparing: 'preparingAt', ready: 'readyAt', served: 'servedAt' }[status];
  kot.status = status;
  kot[stamp] = new Date();
  await kot.save();
  const order = await Order.findById(kot.order);
  if (order) {
    const ids = new Set(kot.items.map(String));
    order.items.forEach((item) => { if (ids.has(String(item._id))) item.kotStatus = status; });
    await order.save();
  }
  const payload = { id: String(kot._id), orderId: String(kot.order), status, kot };
  emitTo('role:kitchen', 'kot:statusUpdated', payload);
  emitTo('role:waiter', 'kot:statusUpdated', payload);
  if (order?.customer) emitTo(`user:${order.customer}`, 'kot:statusUpdated', payload);
  if (status === 'ready') emitTo('role:waiter', 'order:updated', { id: String(kot.order), status: 'ready' });
  if (order?.customer) emitTo(`user:${order.customer}`, 'order:updated', { id: String(kot.order), kotStatus: status });
  return kot;
}

module.exports = { createKOT, updateKOTStatus };
