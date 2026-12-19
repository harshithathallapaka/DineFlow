const ApiError = require('../utils/ApiError');
const Reservation = require('../models/Reservation');
const {
  createReservation, availability, cancelReservation, listReservations, listAllReservations, updateReservationStatus
} = require('../services/reservationService');

async function getAvailability(req, res) {
  const { date, partySize } = req.validated.query;
  const slots = await availability({ date: new Date(`${date}T00:00:00.000Z`), partySize });
  res.json({ success: true, data: { slots } });
}

async function create(req, res) {
  const reservation = await createReservation({
    ...req.body,
    ...(req.user ? { customer: req.user._id } : {})
  });
  res.status(201).json({ success: true, data: reservation, message: 'Reservation confirmed.' });
}

async function list(req, res) {
  const result = await listReservations(req.validated.query);
  res.json({ success: true, data: result.items, pagination: result.pagination });
}

async function listAll(req, res) {
  const reservations = await listAllReservations(req.validated.query);
  res.json({ success: true, data: reservations });
}

async function updateStatus(req, res) {
  const reservation = await updateReservationStatus(req.params.id, req.body.status);
  res.json({ success: true, data: reservation, message: 'Reservation status updated.' });
}

async function getByCode(req, res) {
  const reservation = await Reservation.findOne({ code: req.params.code.toUpperCase() }).populate('table', 'number name').lean();
  if (!reservation) throw new ApiError(404, 'Reservation not found.');
  res.json({ success: true, data: { reservation } });
}

async function cancel(req, res) {
  const reservation = await cancelReservation(req.params.code);
  res.json({ success: true, data: { reservation }, message: 'Reservation cancelled.' });
}

module.exports = { getAvailability, create, list, listAll, updateStatus, getByCode, cancel };
