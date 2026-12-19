const { z } = require('zod');

const id = z.string().regex(/^[a-f\d]{24}$/i, 'A valid identifier is required');
const list = z.object({
  query: z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) }).passthrough(),
  params: z.object({}).passthrough(),
  body: z.any()
});
const write = (body) => z.object({ body, params: z.object({}).passthrough(), query: z.object({}).passthrough() });
const menuItem = z.object({
  name: z.string().trim().min(1).max(120), description: z.string().max(1000).optional(), price: z.coerce.number().nonnegative(),
  category: id, foodType: z.enum(['veg', 'non_veg', 'egg', 'jain']), spiceLevel: z.coerce.number().int().min(0).max(3).default(0),
  prepTimeMin: z.coerce.number().int().min(0).default(15), station: z.enum(['tandoor', 'curry', 'biryani_rice', 'chaat', 'dessert', 'beverage', 'bread']),
  tags: z.array(z.string().trim()).optional(), image: z.string().optional(), isAvailable: z.boolean().optional(), isBestseller: z.boolean().optional()
  }).passthrough();
const table = z.object({ number: z.string().trim().min(1), name: z.string().trim().min(1), zone: z.string().trim().min(1), capacity: z.coerce.number().int().min(1) }).passthrough();
const category = z.object({ name: z.string().trim().min(1), nameHindi: z.string().optional(), sortOrder: z.coerce.number().int().optional(), isActive: z.boolean().optional() }).passthrough();
const reservationDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'A valid date is required.')
  .transform((value) => new Date(`${value}T00:00:00.000Z`));
const indianPhone = z.string().trim().refine(
  (value) => /^(?:\+91)?[6-9]\d{9}$/.test(value.replace(/[\s()-]/g, '')),
  'Enter a valid 10-digit Indian number, with or without +91.'
);
const reservation = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(120),
  phone: indianPhone,
  email: z.string().trim().email('Enter a valid email address.'),
  notes: z.string().trim().max(500, 'Notes must be 500 characters or fewer.').optional().default(''),
  date: reservationDate,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:mm.'),
  partySize: z.coerce.number().int().min(1).max(20)
});
const reservationList = z.object({
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime())).optional(),
    status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  }).passthrough(),
  params: z.object({}).passthrough(),
  body: z.any()
});
const reservationAvailability = z.object({
  query: z.object({
    date: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.')
      .refine((value) => {
        const parsed = new Date(`${value}T00:00:00.000Z`);
        return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
      }, 'A valid date is required.'),
    partySize: z.coerce.number().int().min(1).max(20).default(2)
  }).passthrough(),
  params: z.object({}).passthrough(),
  body: z.any()
});
const orderItems = z.array(z.object({ menuItem: id, qty: z.coerce.number().int().min(1), instructions: z.string().max(500).optional() })).min(1).max(30);
const optionalTrimmedString = (max) => z.string().trim().max(max).optional().transform((value) => value || undefined);
const orderRequestItems = z.array(z.object({
  menuItem: z.string().trim().regex(/^[a-f\d]{24}$/i, 'A valid menu item identifier is required.'),
  qty: z.number().int().min(1),
  instructions: optionalTrimmedString(500)
})).min(1).max(30);

const optionalIndianPhone = z.string().trim().optional().default('').refine(
  (value) => !value || /^(?:\+91)?[6-9]\d{9}$/.test(value.replace(/[\s()-]/g, '')),
  'Enter a valid 10-digit Indian number, with or without +91.'
);

module.exports = {
  id, list, write, menuItem, table, category, reservation, reservationList, reservationAvailability, orderItems,
  login: write(z.object({ email: z.string().trim().email('Enter a valid email address.'), password: z.string().min(1, 'Enter your password.') })),
  register: write(z.object({
    name: z.string().trim().min(2, 'Enter your full name.').max(120),
    email: z.string().trim().email('Enter a valid email address.'),
    phone: optionalIndianPhone,
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128)
  })),
  updateProfile: write(z.object({
    name: z.string().trim().min(2, 'Enter your full name.').max(120),
    phone: optionalIndianPhone
  })),
  createStaff: write(z.object({ name: z.string().trim().min(1), email: z.string().email(), password: z.string().min(8), role: z.enum(['admin', 'waiter', 'kitchen']), isActive: z.boolean().optional() })),
  updateStaff: write(z.object({ name: z.string().trim().min(1), email: z.string().email(), password: z.string().min(8).optional(), role: z.enum(['admin', 'waiter', 'kitchen']), isActive: z.boolean().optional() })),
  tableBody: write(table),
  categoryBody: write(category),
  menuBody: write(menuItem),
  seatBody: write(z.object({ guests: z.coerce.number().int().min(1), reservationCode: z.string().optional() })),
  statusBody: write(z.object({ status: z.string().min(1) })),
  orderBody: write(z.object({ tableId: id, items: orderItems, notes: z.string().max(1000).optional(), courseSequence: z.array(z.string()).optional() })),
  orderRequestBody: write(z.object({
    tableId: z.string().trim().regex(/^[a-f\d]{24}$/i, 'A valid table identifier is required.'),
    items: orderRequestItems,
    notes: optionalTrimmedString(1000)
  })),
  orderRequestRejectBody: write(z.object({ reason: z.string().trim().max(500).optional().default('') })),
  addItemsBody: write(z.object({ items: orderItems, notes: z.string().max(1000).optional() })),
  billBody: write(z.object({ orderId: id, serviceChargePct: z.coerce.number().min(0).max(100).default(0), discount: z.object({ type: z.enum(['flat', 'percent']), value: z.coerce.number().min(0) }).default({ type: 'flat', value: 0 }) })),
  paymentBody: write(z.object({
    billId: id,
    method: z.enum(['cash', 'card', 'upi']),
    upiRef: z.string().trim().max(100).optional(),
    reference: z.string().trim().max(100).optional()
  })),
  movementBody: write(z.object({ item: id, type: z.enum(['in', 'out']), qty: z.coerce.number().positive(), reason: z.string().trim().min(1).max(300) })),
  inventoryBody: write(z.object({ name: z.string().trim().min(1), unit: z.enum(['kg', 'L', 'g', 'pcs']), stock: z.coerce.number().nonnegative(), reorderLevel: z.coerce.number().nonnegative(), costPerUnit: z.coerce.number().nonnegative() }).passthrough()),
  reservationBody: write(reservation),
  reservationStatusParams: z.object({
    params: z.object({ id }),
    body: z.object({ status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']) }),
    query: z.any()
  }),
  paramsId: z.object({ params: z.object({ id }), body: z.any(), query: z.any() }),
  paramsCode: z.object({ params: z.object({ code: z.string().min(1) }), body: z.any(), query: z.any() }),
  statusParams: z.object({ params: z.object({ id }), body: z.object({ status: z.string().min(1) }), query: z.any() }),
  availabilityParams: z.object({ params: z.object({ id }), body: z.object({ isAvailable: z.boolean() }), query: z.any() }),
  activeParams: z.object({ params: z.object({ id }), body: z.object({ isActive: z.boolean() }), query: z.any() })
};
