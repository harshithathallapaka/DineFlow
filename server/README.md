# Rasoi Royale API

Express 4, MongoDB/Mongoose and Socket.IO backend for DineFlow. The API is mounted at `/api/v1`; all JSON responses use `{ success, data?, message?, errors? }`.

## Requirements and setup

- Node.js 20+
- MongoDB 6+ running locally or a MongoDB connection string

```powershell
cd server
npm install
Copy-Item .env.example .env
# Development defaults are applied if optional values are missing; use a 32+ character JWT_SECRET in production.
npm run seed
npm run dev
```

`CLIENT_URL` is a comma-separated CORS allowlist. It includes the default Vite origins on ports 5173 and 5174 for both `localhost` and `127.0.0.1`; append production frontend origins with commas.

Default seeded staff credentials are `admin@rasoi.com`, `waiter@rasoi.com`, and `kitchen@rasoi.com`, each with password `Password@123`. Change these credentials before exposing a deployment. `npm start` starts the production server; `npm test` runs the billing utility tests.

## API overview

Staff endpoints require `Authorization: Bearer <JWT>` from `POST /api/v1/auth/login`. Tokens expire in eight hours. Admin writes use the admin role; orders and table seating are available to waiters; KOT transitions are available to kitchen staff. Customer menu and reservation endpoints are public.

Routes follow the shared DineFlow contract: auth, menu/categories, tables and QR, reservations, orders/KOT, bills/payments, inventory/movements, staff and reports. `GET /api/v1/health` reports whether the HTTP server and MongoDB are available. List responses include pagination metadata. `GET /api/v1/reservations` is available to admins and waiters, defaults to page 1 with 20 records, and accepts `date`, `status`, `search`, `page`, and `limit`; its response contains `data: [...]` and `pagination`. `PATCH /api/v1/reservations/:id/status` accepts `confirmed`, `cancelled`, `completed`, or `no_show`. Public reservation slots are returned as `data.slots` with an availability flag; `date` is required in `YYYY-MM-DD` format and `partySize` defaults to 2. `FRONTEND_URL` is used to generate table QR data URLs.

Customer menu requests are created publicly with `POST /api/v1/order-requests` using `{ tableId, items: [{ menuItem, qty, instructions }] }`. Customers without a QR table can load available choices from public `GET /api/v1/tables/public` (only `_id`, `number`, `name`, and `zone` are returned). Staff can list requests with `GET /api/v1/order-requests?status=pending`; waiter/admin roles can accept or reject a request at `/api/v1/order-requests/:id/accept` or `/api/v1/order-requests/:id/reject` (optional `{ reason }`). Accepting creates or extends the table's open order and sends a KOT.

After `npm run seed`, sign in with `admin@rasoi.com` / `Password@123` and use the returned token to test the sample reservation:

```powershell
$token = (Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/v1/auth/login -ContentType 'application/json' -Body '{"email":"admin@rasoi.com","password":"Password@123"}').data.token
Invoke-RestMethod -Method Get -Uri 'http://localhost:5000/api/v1/reservations?page=1&limit=20' -Headers @{ Authorization = "Bearer $token" }
```

The seed is idempotent and creates a sample booking with code `RR-SEED01` for tomorrow.

## Real-time events

Connect Socket.IO at the server origin with `io(url, { auth: { token } })`. Staff handshakes verify the JWT and join `role:admin`, `role:waiter`, or `role:kitchen`. Customer menu sockets may connect without a staff token; after creating a request, subscribe to its status with `socket.emit('orderRequest:subscribe', requestId, customerToken)`, using the private access token returned by the public create response. Staff events are emitted to relevant role rooms, including `orderRequest:new` and `orderRequest:updated`, alongside `order:new`, `order:updated`, `kot:new`, `kot:statusUpdated`, `table:statusChanged`, reservation events, and `inventory:lowStock`.

## Production notes

Use HTTPS, strong secrets, a restricted `CLIENT_URL`, managed MongoDB backups, and changed seeded credentials. This service does not store payment-card details; payment records only retain the payment method and optional UPI reference.
