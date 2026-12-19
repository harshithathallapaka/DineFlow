const Reservation = require('../models/Reservation');
const Table = require('../models/Table');
const ApiError = require('../utils/ApiError');
const generateCode = require('../utils/generateCode');
const { emitTo } = require('../config/socket');

const activeStatuses = ['confirmed'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};
const makeSlots = () => {
  const slots = [];
  for (const [start, end] of [[12 * 60, 15 * 60 + 30], [19 * 60, 23 * 60 + 30]]) {
    for (let minute = start; minute <= end; minute += 30) {
      slots.push(`${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);
    }
  }
  return slots;
};
const dayRange = (date) => {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { $gte: start, $lt: end };
};

async function availability({ date, partySize }) {
  const tables = await Table.find({ capacity: { $gte: partySize } }).select('_id number capacity').lean();
  const bookings = await Reservation.find({ date: dayRange(date), status: { $in: activeStatuses } }).select('table slot').lean();
  const slots = makeSlots().map((time) => {
    const start = toMinutes(time);
    const freeTables = tables.filter((table) => !bookings.some((booking) => (
      String(booking.table) === String(table._id) &&
      Math.abs(toMinutes(booking.slot) - start) < 90
    )));
    return { time, available: freeTables.length > 0, tablesAvailable: freeTables.length };
  });
  return slots;
}

async function createReservation(input) {
  if (!makeSlots().includes(input.time)) throw new ApiError(400, 'Choose a valid reservation slot.');
  const slots = await availability({ date: input.date, partySize: input.partySize });
  if (!slots.find((slot) => slot.time === input.time && slot.available)) throw new ApiError(409, 'No tables are available for this slot.');

  const candidates = await Table.find({ capacity: { $gte: input.partySize } }).select('_id number').lean();
  const bookings = await Reservation.find({ date: dayRange(input.date), status: { $in: activeStatuses } }).select('table slot').lean();
  const selectedTable = candidates.find((table) => !bookings.some((booking) => (
    String(booking.table) === String(table._id) &&
    Math.abs(toMinutes(booking.slot) - toMinutes(input.time)) < 90
  )));
  if (!selectedTable) throw new ApiError(409, 'That table was just reserved. Please choose another time.');

  let reservation;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      reservation = await Reservation.create({
        ...input,
        slot: input.time,
        table: selectedTable._id,
        status: 'confirmed',
        code: generateCode()
      });
      break;
    } catch (error) {
      if (error.code !== 11000 || attempt === 3) throw error;
    }
  }
  const table = await Table.findById(selectedTable._id);
  if (table && table.status === 'available') {
    table.status = 'reserved';
    await table.save();
    emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  }
  const populated = await reservation.populate('table', 'number name zone');
  emitTo('role:admin', 'reservation:created', populated);
  emitTo('role:waiter', 'reservation:created', populated);
  return populated;
}

async function cancelReservation(code) {
  const reservation = await Reservation.findOneAndUpdate(
    { code: code.toUpperCase(), status: 'confirmed' },
    { status: 'cancelled' },
    { new: true }
  );
  if (!reservation) throw new ApiError(404, 'Active reservation not found.');
  await releaseTableIfUnused(reservation);
  const populated = await reservation.populate('table', 'number name zone');
  emitTo('role:admin', 'reservation:cancelled', populated);
  emitTo('role:waiter', 'reservation:cancelled', populated);
  return populated;
}

async function releaseTableIfUnused(reservation) {
  const stillReserved = await Reservation.exists({ table: reservation.table, date: reservation.date, status: 'confirmed' });
  const table = await Table.findById(reservation.table);
  if (!stillReserved && table && table.status === 'reserved') {
    table.status = 'available';
    await table.save();
    emitTo('role:waiter', 'table:statusChanged', { id: String(table._id), status: table.status });
  }
}

async function listReservations({ date, status, search, page, limit }) {
  const filter = {};
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    filter.date = { $gte: start, $lt: end };
  }
  if (status) filter.status = status;
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ code: expression }, { name: expression }, { phone: expression }];
  }
  const [items, total] = await Promise.all([
    Reservation.find(filter)
      .sort({ date: -1, slot: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('table', 'number name zone')
      .lean(),
    Reservation.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function listAllReservations({ date, status }) {
  const filter = {};
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    filter.date = { $gte: start, $lt: end };
  }
  if (status) filter.status = status;
  return Reservation.find(filter)
    .sort({ createdAt: -1 })
    .populate('table', 'number name zone')
    .lean();
}

async function updateReservationStatus(id, status) {
  const reservation = await Reservation.findById(id);
  if (!reservation) throw new ApiError(404, 'Reservation not found.');
  const wasConfirmed = reservation.status === 'confirmed';
  reservation.status = status;
  await reservation.save();
  if (wasConfirmed && status !== 'confirmed') await releaseTableIfUnused(reservation);
  const populated = await reservation.populate('table', 'number name zone');
  emitTo('role:admin', 'reservation:statusChanged', populated);
  emitTo('role:waiter', 'reservation:statusChanged', populated);
  return populated;
}

module.exports = {
  availability, createReservation, cancelReservation, listReservations, listAllReservations, updateReservationStatus,
  makeSlots, dayRange, toMinutes
};
