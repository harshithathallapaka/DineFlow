const Order = require('../models/Order');
const Reservation = require('../models/Reservation');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');

function rangeMatch(from, to) {
  const createdAt = {};
  if (from) createdAt.$gte = new Date(from);
  if (to) {
    const end = new Date(to);
    end.setDate(end.getDate() + 1);
    createdAt.$lt = end;
  }
  return Object.keys(createdAt).length ? { createdAt } : {};
}

async function summary(match) {
  const [sales, orderCount, reservationCount, lowStock] = await Promise.all([
    Bill.aggregate([{ $match: { ...match, status: 'paid' } }, { $group: { _id: null, revenue: { $sum: '$grandTotal' }, gst: { $sum: { $add: ['$cgst', '$sgst'] } } } }]),
    Order.countDocuments(match),
    Reservation.countDocuments(match),
    require('../models/InventoryItem').countDocuments({ $expr: { $lte: ['$stock', '$reorderLevel'] } })
  ]);
  return { revenue: sales[0]?.revenue || 0, gst: sales[0]?.gst || 0, orders: orderCount, reservations: reservationCount, lowStock };
}

async function salesByDay(match) {
  const [result] = await Bill.aggregate([
    { $match: { ...match, status: 'paid' } },
    { $facet: {
      days: [
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, revenue: { $sum: '$grandTotal' }, orders: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ],
      totals: [{ $group: { _id: null, revenue: { $sum: '$grandTotal' }, bills: { $sum: 1 } } }]
    } }
  ]);
  return result?.days || [];
}

async function topItems(match) {
  return Order.aggregate([
    { $match: { ...match, status: { $in: ['billed', 'paid'] } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.menuItem', name: { $first: '$items.name' }, quantity: { $sum: '$items.qty' }, revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } } } },
    { $sort: { quantity: -1 } }, { $limit: 10 }
  ]);
}

async function paymentSplit(match) {
  return Payment.aggregate([
    { $lookup: { from: 'bills', localField: 'bill', foreignField: '_id', as: 'bill' } },
    { $unwind: '$bill' }, { $match: { 'bill.status': 'paid', 'bill.createdAt': match.createdAt || { $exists: true } } },
    { $group: { _id: '$method', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { amount: -1 } }
  ]);
}

async function gst(match) {
  return Bill.aggregate([
    { $match: { ...match, status: 'paid' } },
    { $group: { _id: null, taxable: { $sum: { $add: ['$subtotal', '$serviceCharge.amount', { $multiply: ['$discount.amount', -1] }] } }, cgst: { $sum: '$cgst' }, sgst: { $sum: '$sgst' }, totalGST: { $sum: { $add: ['$cgst', '$sgst'] } } } }
  ]);
}

module.exports = { rangeMatch, summary, salesByDay, topItems, paymentSplit, gst };
