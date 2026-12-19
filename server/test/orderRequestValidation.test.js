const test = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../src/utils/schemas');
const validate = require('../src/middleware/validate');

const tableId = '507f1f77bcf86cd799439011';
const menuItemId = '507f191e810c19729de860ea';

test('order request schema accepts Mongo IDs and numeric quantities and trims blank optional text', () => {
  const result = schemas.orderRequestBody.safeParse({
    body: {
      tableId,
      items: [{ menuItem: menuItemId, qty: 2, instructions: '   ' }],
      notes: '  '
    },
    params: {},
    query: {}
  });

  assert.equal(result.success, true);
  assert.equal(result.data.body.items[0].instructions, undefined);
  assert.equal(result.data.body.notes, undefined);
});

test('order request validation returns field and msg for a nonnumeric quantity', () => {
  let validationError;
  validate(schemas.orderRequestBody)({
    method: 'POST',
    path: '/test',
    body: { tableId, items: [{ menuItem: menuItemId, qty: '2' }] },
    params: {},
    query: {}
  }, {}, (error) => { validationError = error; });

  assert.equal(validationError.statusCode, 400);
  assert.deepEqual(validationError.errors, [{
    field: 'items.0.qty',
    msg: 'Expected number, received string'
  }]);
});

test('order request validation identifies a numeric mock menu ID', () => {
  let validationError;
  validate(schemas.orderRequestBody)({
    method: 'POST',
    path: '/test',
    body: { tableId, items: [{ menuItem: 42, qty: 2 }] },
    params: {},
    query: {}
  }, {}, (error) => { validationError = error; });

  assert.deepEqual(validationError.errors, [{
    field: 'items.0.menuItem',
    msg: 'Expected string, received number'
  }]);
});
