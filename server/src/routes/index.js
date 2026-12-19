const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const schemas = require('../utils/schemas');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimiters');
const { frontendUrl, nodeEnv, paymentGatewayMode } = require('../config/env');
const { emitTo } = require('../config/socket');
const authController = require('../controllers/authController');
const reservationController = require('../controllers/reservationController');
const { createKOT, updateKOTStatus } = require('../services/kotService');
const { createBill, createPayment } = require('../services/billingService');
const { cancelReservation } = require('../services/reservationService');
const reports = require('../services/reportService');
const User = require('../models/User');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');
const Table = require('../models/Table');
const Reservation = require('../models/Reservation');
const Order = require('../models/Order');
const OrderRequest = require('../models/OrderRequest');
const KOT = require('../models/KOT');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');
const InventoryItem = require('../models/InventoryItem');
const StockMovement = require('../models/StockMovement');

const router = express.Router();
const send = (res, data, message = undefined, status = 200) => res.status(status).json({ success: true, data, ...(message ? { message } : {}) });
const pageOptions = (req) => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Math.max(1, Number(req.query.limit) || 50)) });
const pageData = async (Model, filter, req, populate = '') => {
  const { page, limit } = pageOptions(req);
  const [items, total] = await Promise.all([
    Model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(populate).lean(),
    Model.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};
const idParam = validate(schemas.paramsId);

router.get('/health', (req, res) => res.json({
  success: true,
  message: 'Server running',
  db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
}));

router.post('/auth/register', registerLimiter, validate(schemas.register), asyncHandler(authController.register));
router.post('/auth/login', loginLimiter, validate(schemas.login), asyncHandler(authController.login));
router.get('/auth/me', auth, asyncHandler(authController.me));
router.patch('/auth/me', auth, validate(schemas.updateProfile), asyncHandler(authController.updateMe));

router.get('/categories', asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  send(res, { items: categories });
}));
router.get('/menu', asyncHandler(async (req, res) => {
  const filter = req.query.includeUnavailable === 'true' ? {} : { isAvailable: true };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.foodType) filter.foodType = req.query.foodType;
  if (req.query.search) filter.$text = { $search: String(req.query.search).slice(0, 100) };
  const sort = req.query.sort === 'price' ? { price: 1 } : req.query.sort === '-price' ? { price: -1 } : req.query.sort === 'name' ? { name: 1 } : { isBestseller: -1, name: 1 };
  const { page, limit } = pageOptions(req);
  const [items, total] = await Promise.all([
    MenuItem.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate('category').lean(),
    MenuItem.countDocuments(filter)
  ]);
  send(res, { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));
router.get('/menu/:id', idParam, asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id).populate('category').lean();
  if (!item) throw new ApiError(404, 'Menu item not found.');
  send(res, item);
}));

router.get('/tables/public', asyncHandler(async (req, res) => {
  const tables = await Table.find({}).select('_id number name zone').sort({ number: 1 }).lean();
  send(res, tables);
}));
router.get('/tables/:id/public', idParam, asyncHandler(async (req, res) => {
  const table = await Table.findById(req.params.id).select('number name zone capacity status').lean();
  if (!table) throw new ApiError(404, 'Table not found.');
  send(res, table);
}));
router.get('/reservations/availability', validate(schemas.reservationAvailability), asyncHandler(reservationController.getAvailability));
router.get('/reservations/code/:code', validate(schemas.paramsCode), asyncHandler(reservationController.getByCode));
router.delete('/reservations/code/:code', validate(schemas.paramsCode), asyncHandler(reservationController.cancel));
router.post('/reservations', optionalAuth, (req, res, next) => {
  if (nodeEnv === 'development') console.log('Incoming reservation request body:', req.body);
  next();
}, validate(schemas.reservationBody), asyncHandler(reservationController.create));
router.get('/reservations', auth, authorize('admin', 'waiter'), validate(schemas.reservationList), asyncHandler(reservationController.list));
router.patch('/reservations/:id/status', auth, authorize('admin', 'waiter'), validate(schemas.reservationStatusParams), asyncHandler(reservationController.updateStatus));

router.get('/tables', auth, authorize('admin', 'waiter', 'kitchen'), asyncHandler(async (req, res) => send(res, await pageData(Table, {}, req))));
router.post('/tables', auth, authorize('admin'), validate(schemas.tableBody), asyncHandler(async (req, res) => send(res, await Table.create(req.body), 'Table created.', 201)));
router.put('/tables/:id', auth, authorize('admin'), idParam, validate(schemas.tableBody), asyncHandler(async (req, res) => {
  const table = await Table.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!table) throw new ApiError(404, 'Table not found.');
  send(res, table, 'Table updated.');
}));
router.delete('/tables/:id', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  const table = await Table.findById(req.params.id);
  if (!table) throw new ApiError(404, 'Table not found.');
  if (table.currentOrder) throw new ApiError(409, 'Cannot delete a table with an active order.');
  await table.deleteOne();
  send(res, { id: req.params.id }, 'Table deleted.');
}));
router.get('/tables/:id/qr', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  const table = await Table.findById(req.params.id);
  if (!table) throw new ApiError(404, 'Table not found.');
  const url = `${frontendUrl.replace(/\/$/, '')}/menu?table=${encodeURIComponent(table.id)}`;
  const dataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'H', margin: 2, width: 480 });
  table.qrCodeUrl = dataUrl;
  await table.save();
  send(res, { dataUrl, url });
}));
router.patch('/tables/:id/status', auth, authorize('admin', 'waiter'), idParam, validate(schemas.statusParams), asyncHandler(async (req, res) => {
  const allowed = ['available', 'reserved', 'occupied', 'needs_bill'];
  if (!allowed.includes(req.body.status)) throw new ApiError(400, 'Invalid table status.');
  const table = await Table.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
  if (!table) throw new ApiError(404, 'Table not found.');
  emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  emitTo('role:admin', 'table:statusChanged', { id: String(table._id), status: table.status });
  send(res, table);
}));
router.post('/tables/:id/seat', auth, authorize('admin', 'waiter'), idParam, validate(schemas.seatBody), asyncHandler(async (req, res) => {
  const table = await Table.findById(req.params.id);
  if (!table) throw new ApiError(404, 'Table not found.');
  if (table.status === 'occupied' || table.status === 'needs_bill') throw new ApiError(409, 'Table is already occupied.');
  if (req.body.guests > table.capacity) throw new ApiError(400, 'Guest count exceeds table capacity.');
  if (req.body.reservationCode) {
    const reservation = await Reservation.findOne({ code: req.body.reservationCode.toUpperCase(), table: table._id, status: 'confirmed' });
    if (!reservation) throw new ApiError(404, 'Active reservation for this table not found.');
    reservation.status = 'completed';
    await reservation.save();
  }
  table.status = 'occupied';
  await table.save();
  emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  send(res, table, 'Guests seated.');
}));

router.post('/menu', auth, authorize('admin'), validate(schemas.menuBody), asyncHandler(async (req, res) => send(res, await MenuItem.create(req.body), 'Menu item created.', 201)));
router.put('/menu/:id', auth, authorize('admin'), idParam, validate(schemas.menuBody), asyncHandler(async (req, res) => {
  const item = await MenuItem.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!item) throw new ApiError(404, 'Menu item not found.');
  send(res, item);
}));
router.delete('/menu/:id', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  const item = await MenuItem.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, 'Menu item not found.');
  send(res, { id: req.params.id });
}));
router.patch('/menu/:id/availability', auth, authorize('admin'), idParam, validate(schemas.availabilityParams), asyncHandler(async (req, res) => {
  if (typeof req.body.isAvailable !== 'boolean') throw new ApiError(400, 'isAvailable must be a boolean.');
  const item = await MenuItem.findByIdAndUpdate(req.params.id, { isAvailable: req.body.isAvailable }, { new: true });
  if (!item) throw new ApiError(404, 'Menu item not found.');
  send(res, item);
}));

router.post('/categories', auth, authorize('admin'), validate(schemas.categoryBody), asyncHandler(async (req, res) => send(res, await Category.create(req.body), 'Category created.', 201)));
router.put('/categories/:id', auth, authorize('admin'), idParam, validate(schemas.categoryBody), asyncHandler(async (req, res) => {
  const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!category) throw new ApiError(404, 'Category not found.');
  send(res, category);
}));
router.delete('/categories/:id', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  const used = await MenuItem.exists({ category: req.params.id });
  if (used) throw new ApiError(409, 'Move or remove menu items before deleting this category.');
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw new ApiError(404, 'Category not found.');
  send(res, { id: req.params.id });
}));

async function buildOrderItems(items) {
  const ids = [...new Set(items.map((item) => item.menuItem))];
  const menu = await MenuItem.find({ _id: { $in: ids }, isAvailable: true }).lean();
  const byId = new Map(menu.map((item) => [String(item._id), item]));
  if (menu.length !== ids.length) throw new ApiError(400, 'One or more menu items are unavailable.');
  return items.map(({ menuItem, qty, instructions }) => {
    const source = byId.get(menuItem);
    return { menuItem: source._id, name: source.name, price: source.price, qty, instructions: instructions || '', kotStatus: 'pending' };
  });
}
router.post('/order-requests', optionalAuth, validate(schemas.orderRequestBody), asyncHandler(async (req, res) => {
  const table = await Table.findById(req.body.tableId);
  if (!table) throw new ApiError(404, 'The selected table was not found. Please choose a valid table.');
  const orderItems = await buildOrderItems(req.body.items);
  const customerToken = crypto.randomBytes(32).toString('hex');
  const request = await OrderRequest.create({
    table: table._id,
    customer: req.user?._id || null,
    items: orderItems.map(({ menuItem, name, price, qty, instructions }) => ({ menuItem, name, price, qty, instructions })),
    subtotal: orderItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    notes: req.body.notes || '',
    accessTokenHash: crypto.createHash('sha256').update(customerToken).digest('hex')
  });
  const populated = await request.populate('table', 'number name');
  const waiterPayload = populated.toObject();
  delete waiterPayload.accessTokenHash;
  emitTo('role:waiter', 'orderRequest:new', waiterPayload);
  if (req.user?._id) emitTo(`user:${req.user._id}`, 'orderRequest:updated', waiterPayload);
  send(res, { ...waiterPayload, customerToken }, 'Your server has been notified.', 201);
}));
router.get('/order-requests', auth, authorize('waiter', 'admin'), asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!['pending', 'accepted', 'rejected'].includes(String(req.query.status))) throw new ApiError(400, 'Invalid order request status.');
    filter.status = String(req.query.status);
  }
  const requests = await OrderRequest.find(filter).sort({ createdAt: -1 }).populate('table', 'number name').lean();
  send(res, requests);
}));
router.patch('/order-requests/:id/accept', auth, authorize('waiter', 'admin'), idParam, asyncHandler(async (req, res) => {
  const request = await OrderRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { status: 'accepted' },
    { new: true }
  );
  if (!request) {
    const exists = await OrderRequest.exists({ _id: req.params.id });
    if (!exists) throw new ApiError(404, 'Customer request not found.');
    throw new ApiError(409, 'This customer request has already been handled.');
  }

  try {
    const table = await Table.findById(request.table);
    if (!table) throw new ApiError(404, 'Table not found.');
    if (table.status === 'needs_bill') throw new ApiError(409, 'This table is awaiting payment.');

    const items = request.items.map((item) => ({
      menuItem: item.menuItem,
      name: item.name,
      price: item.price,
      qty: item.qty,
      instructions: item.instructions || '',
      kotStatus: 'pending'
    }));
    let order = table.currentOrder
      ? await Order.findOne({ _id: table.currentOrder, status: 'open' })
      : null;
    let addedItems = items;
    if (order) {
      order.items.push(...items);
      order.subtotal = order.items.reduce((sum, item) => sum + item.price * item.qty, 0);
      if (!order.customer && request.customer) order.customer = request.customer;
      if (request.notes) order.notes = [order.notes, request.notes].filter(Boolean).join('\n');
      await order.save();
      addedItems = order.items.slice(-items.length);
    } else {
      order = await Order.create({
        table: table._id,
        customer: request.customer || null,
        items,
        notes: request.notes || '',
        waiter: req.user._id,
        subtotal: items.reduce((sum, item) => sum + item.price * item.qty, 0)
      });
      addedItems = order.items;
      table.currentOrder = order._id;
    }

    table.status = 'occupied';
    await table.save();
    const kot = await createKOT(order, addedItems);
    const populatedOrder = await order.populate('table', 'number name zone');
    const populatedRequest = await OrderRequest.findById(request._id).populate('table', 'number name');
    emitTo('role:waiter', 'order:new', populatedOrder);
    emitTo('role:admin', 'order:new', populatedOrder);
    if (addedItems !== items) emitTo('role:waiter', 'order:updated', populatedOrder);
    emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
    emitTo('role:admin', 'table:statusChanged', { id: String(table._id), status: table.status });
    emitTo('role:waiter', 'orderRequest:updated', populatedRequest);
    emitTo('role:admin', 'orderRequest:updated', populatedRequest);
    emitTo(`order-request:${request._id}`, 'orderRequest:updated', populatedRequest);
    if (request.customer) {
      emitTo(`user:${request.customer}`, 'orderRequest:updated', populatedRequest);
      emitTo(`user:${request.customer}`, 'order:updated', populatedOrder);
    }
    send(res, { request: populatedRequest, order: populatedOrder, kot }, 'Request accepted and sent to the kitchen.');
  } catch (error) {
    await OrderRequest.updateOne({ _id: request._id, status: 'accepted' }, { status: 'pending' });
    throw error;
  }
}));
router.patch('/order-requests/:id/reject', auth, authorize('waiter', 'admin'), idParam, validate(schemas.orderRequestRejectBody), asyncHandler(async (req, res) => {
  const request = await OrderRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { status: 'rejected', rejectionReason: req.body.reason || '' },
    { new: true }
  ).populate('table', 'number name');
  if (!request) {
    const exists = await OrderRequest.exists({ _id: req.params.id });
    if (!exists) throw new ApiError(404, 'Customer request not found.');
    throw new ApiError(409, 'This customer request has already been handled.');
  }
  emitTo('role:waiter', 'orderRequest:updated', request);
  emitTo('role:admin', 'orderRequest:updated', request);
  emitTo(`order-request:${request._id}`, 'orderRequest:updated', request);
  if (request.customer) emitTo(`user:${request.customer}`, 'orderRequest:updated', request);
  send(res, request, 'Customer request rejected.');
}));
router.post('/orders', auth, authorize('admin', 'waiter'), validate(schemas.orderBody), asyncHandler(async (req, res) => {
  const table = await Table.findById(req.body.tableId);
  if (!table) throw new ApiError(404, 'Table not found.');
  if (table.status === 'needs_bill') throw new ApiError(409, 'Table is awaiting payment.');
  if (table.currentOrder) {
    const activeOrder = await Order.findOne({ _id: table.currentOrder, status: 'open' }).select('_id');
    if (activeOrder) throw new ApiError(409, 'This table already has an open order. Add items to that order instead.');
  }
  const items = await buildOrderItems(req.body.items);
  const order = await Order.create({
    table: table._id, items, notes: req.body.notes || '', courseSequence: req.body.courseSequence || [],
    waiter: req.user._id, subtotal: items.reduce((sum, item) => sum + item.price * item.qty, 0)
  });
  table.status = 'occupied';
  table.currentOrder = order._id;
  await table.save();
  const kot = await createKOT(order, order.items);
  const populated = await order.populate('table', 'number name zone');
  emitTo('role:waiter', 'order:new', populated);
  emitTo('role:admin', 'order:new', populated);
  emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  send(res, { order: populated, kot }, 'Order sent to kitchen.', 201);
}));
router.put('/orders/:id/items', auth, authorize('admin', 'waiter'), idParam, validate(schemas.addItemsBody), asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.status !== 'open') throw new ApiError(409, 'Items can only be added to an open order.');
  const items = await buildOrderItems(req.body.items);
  order.items.push(...items);
  order.subtotal = order.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  if (req.body.notes) order.notes = req.body.notes;
  await order.save();
  const kot = await createKOT(order, order.items.slice(-items.length));
  emitTo('role:waiter', 'order:updated', order);
  send(res, { order, kot }, 'Additional items sent to kitchen.');
}));
router.get('/orders', auth, authorize('admin', 'waiter', 'kitchen'), asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.tableId) filter.table = req.query.tableId;
  if (req.query.status) filter.status = req.query.status;
  send(res, await pageData(Order, filter, req, 'table waiter'));
}));
router.get('/orders/:id', auth, authorize('admin', 'waiter', 'kitchen'), idParam, asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate('table waiter', 'number name zone email').lean();
  if (!order) throw new ApiError(404, 'Order not found.');
  send(res, order);
}));
router.get('/kots', auth, authorize('admin', 'waiter', 'kitchen'), asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const data = await pageData(KOT, filter, req, [
    { path: 'table', select: 'number name zone' },
    { path: 'order', select: 'items notes waiter', populate: { path: 'items.menuItem', select: 'station' } }
  ]);
  send(res, data);
}));
router.put('/kots/:id/status', auth, authorize('admin', 'kitchen'), idParam, validate(schemas.statusParams), asyncHandler(async (req, res) => send(res, await updateKOTStatus(req.params.id, req.body.status))));

router.get('/bills/config', auth, authorize('admin', 'waiter'), (req, res) => send(res, { paymentGatewayMode }));
router.post('/bills', auth, authorize('admin', 'waiter'), validate(schemas.billBody), asyncHandler(async (req, res) => {
  const bill = await createBill(req.body);
  send(res, { bill }, 'Bill created.', 201);
}));
router.get('/bills/:id', auth, authorize('admin', 'waiter'), idParam, asyncHandler(async (req, res) => {
  const bill = await Bill.findById(req.params.id).populate({ path: 'order', populate: { path: 'table' } }).lean();
  if (!bill) throw new ApiError(404, 'Bill not found.');
  const payment = await Payment.findOne({ bill: bill._id }).lean();
  send(res, { ...bill, payment: payment || null });
}));
router.post('/payments', auth, authorize('admin', 'waiter'), validate(schemas.paymentBody), asyncHandler(async (req, res) => send(res, await createPayment(req.body), 'Payment recorded.', 201)));

const deriveKotStage = (items = []) => {
  if (!items.length) return 'pending';
  if (items.every((item) => item.kotStatus === 'served')) return 'served';
  if (items.some((item) => item.kotStatus === 'ready')) return 'ready';
  if (items.some((item) => item.kotStatus === 'preparing')) return 'preparing';
  return 'pending';
};

router.get('/customer/orders', auth, authorize('customer'), asyncHandler(async (req, res) => {
  const [orders, requests] = await Promise.all([
    Order.find({ customer: req.user._id }).sort({ createdAt: -1 }).populate('table', 'number name zone').lean(),
    OrderRequest.find({ customer: req.user._id, status: { $in: ['pending', 'rejected'] } }).sort({ createdAt: -1 }).populate('table', 'number name zone').lean()
  ]);
  const orderIds = orders.map((order) => order._id);
  const bills = orderIds.length ? await Bill.find({ order: { $in: orderIds } }).lean() : [];
  const billIds = bills.map((bill) => bill._id);
  const payments = billIds.length ? await Payment.find({ bill: { $in: billIds } }).lean() : [];
  const billByOrder = new Map(bills.map((bill) => [String(bill.order), bill]));
  const paymentByBill = new Map(payments.map((payment) => [String(payment.bill), payment]));

  const enrichedOrders = orders.map((order) => {
    const bill = billByOrder.get(String(order._id)) || null;
    const payment = bill ? (paymentByBill.get(String(bill._id)) || null) : null;
    return {
      ...order,
      kotStatus: deriveKotStage(order.items),
      bill,
      payment
    };
  });
  send(res, { orders: enrichedOrders, requests });
}));

router.get('/customer/orders/:id', auth, authorize('customer'), idParam, asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id }).populate('table', 'number name zone').lean();
  if (!order) throw new ApiError(404, 'Order not found.');
  const bill = await Bill.findOne({ order: order._id }).lean();
  const payment = bill ? await Payment.findOne({ bill: bill._id }).lean() : null;
  const kots = await KOT.find({ order: order._id }).sort({ createdAt: 1 }).lean();
  send(res, { ...order, kotStatus: deriveKotStage(order.items), bill, payment, kots });
}));

router.get('/customer/reservations', auth, authorize('customer'), asyncHandler(async (req, res) => {
  const reservations = await Reservation.find({
    $or: [{ customer: req.user._id }, { email: req.user.email.toLowerCase() }]
  }).sort({ date: -1, slot: 1 }).populate('table', 'number name zone').lean();
  send(res, { items: reservations });
}));

router.delete('/customer/reservations/:id', auth, authorize('customer'), idParam, asyncHandler(async (req, res) => {
  const reservation = await Reservation.findOne({
    _id: req.params.id,
    $or: [{ customer: req.user._id }, { email: req.user.email.toLowerCase() }]
  }).lean();
  if (!reservation) throw new ApiError(404, 'Reservation not found.');
  if (reservation.status !== 'confirmed') throw new ApiError(409, 'Only confirmed reservations can be cancelled.');
  const cancelled = await cancelReservation(reservation.code);
  send(res, { reservation: cancelled }, 'Reservation cancelled.');
}));

router.get('/inventory', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await pageData(InventoryItem, {}, req))));
router.post('/inventory', auth, authorize('admin'), validate(schemas.inventoryBody), asyncHandler(async (req, res) => send(res, await InventoryItem.create(req.body), 'Inventory item created.', 201)));
router.put('/inventory/:id', auth, authorize('admin'), idParam, validate(schemas.inventoryBody), asyncHandler(async (req, res) => {
  const item = await InventoryItem.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!item) throw new ApiError(404, 'Inventory item not found.');
  send(res, item);
}));
router.delete('/inventory/:id', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  const item = await InventoryItem.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, 'Inventory item not found.');
  send(res, { id: req.params.id });
}));
router.post('/inventory/movements', auth, authorize('admin'), validate(schemas.movementBody), asyncHandler(async (req, res) => {
  const { item: id, type, qty, reason } = req.body;
  const update = type === 'in' ? { $inc: { stock: qty } } : { $inc: { stock: -qty } };
  const filter = type === 'out' ? { _id: id, stock: { $gte: qty } } : { _id: id };
  const item = await InventoryItem.findOneAndUpdate(filter, update, { new: true, runValidators: true });
  if (!item) throw new ApiError(409, 'Insufficient stock or inventory item not found.');
  const movement = await StockMovement.create({ item: id, type, qty, reason, by: req.user._id });
  if (item.stock <= item.reorderLevel) emitTo('role:admin', 'inventory:lowStock', item);
  send(res, { movement, item }, 'Stock movement recorded.', 201);
}));
router.get('/inventory/movements', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await pageData(StockMovement, {}, req, 'item by'))));

router.get('/staff', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await pageData(User, {}, req).then((result) => {
  result.items = result.items.map(({ passwordHash, ...user }) => user);
  return result;
}))));
router.post('/staff', auth, authorize('admin'), validate(schemas.createStaff), asyncHandler(async (req, res) => {
  const { password, ...details } = req.body;
  const user = await User.create({ ...details, passwordHash: await bcrypt.hash(password, 12) });
  send(res, { id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive }, 'Staff member created.', 201);
}));
router.put('/staff/:id', auth, authorize('admin'), idParam, validate(schemas.updateStaff), asyncHandler(async (req, res) => {
  const { password, ...details } = req.body;
  if (password) details.passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findByIdAndUpdate(req.params.id, details, { new: true, runValidators: true }).select('-passwordHash');
  if (!user) throw new ApiError(404, 'Staff member not found.');
  send(res, user);
}));
router.delete('/staff/:id', auth, authorize('admin'), idParam, asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw new ApiError(400, 'You cannot delete your own account.');
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw new ApiError(404, 'Staff member not found.');
  send(res, { id: req.params.id });
}));
router.patch('/staff/:id/active', auth, authorize('admin'), idParam, validate(schemas.activeParams), asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean.');
  const user = await User.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true }).select('-passwordHash');
  if (!user) throw new ApiError(404, 'Staff member not found.');
  send(res, user);
}));

router.get('/reports/summary', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await reports.summary(reports.rangeMatch(req.query.from, req.query.to)))));
router.get('/reports/sales-by-day', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await reports.salesByDay(reports.rangeMatch(req.query.from, req.query.to)))));
router.get('/reports/top-items', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await reports.topItems(reports.rangeMatch(req.query.from, req.query.to)))));
router.get('/reports/payment-split', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await reports.paymentSplit(reports.rangeMatch(req.query.from, req.query.to)))));
router.get('/reports/gst', auth, authorize('admin'), asyncHandler(async (req, res) => send(res, await reports.gst(reports.rangeMatch(req.query.from, req.query.to)))));

module.exports = router;
