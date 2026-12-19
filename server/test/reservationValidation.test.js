const test = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../src/utils/schemas');

const request = (phone, overrides = {}) => ({
  body: {
    name: 'Riya Sharma',
    phone,
    email: 'riya@example.com',
    date: '2026-12-17',
    time: '19:00',
    partySize: '2',
    notes: '',
    ...overrides
  },
  params: {},
  query: {}
});

test('accepts 10-digit Indian phones with optional +91 and empty notes', () => {
  for (const phone of ['9876543210', '+919876543210', '+91 98765-43210']) {
    const result = schemas.reservationBody.safeParse(request(phone));
    assert.equal(result.success, true);
    assert.equal(result.data.body.partySize, 2);
    assert.equal(result.data.body.notes, '');
    assert.ok(result.data.body.date instanceof Date);
  }
});

test('reports invalid reservation phone with a field-specific message', () => {
  const result = schemas.reservationBody.safeParse(request('1234567'));
  assert.equal(result.success, false);
  const phoneIssue = result.error.issues.find((issue) => issue.path.join('.') === 'body.phone');
  assert.equal(phoneIssue.message, 'Enter a valid 10-digit Indian number, with or without +91.');
});
