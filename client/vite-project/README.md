# Rasoi Royale · DineFlow

Responsive React 18/Vite interface for the Rasoi Royale Indian fine-dining system. Includes public landing/menu/reservation flows and staff workspaces for admin, waiters and kitchen.

## Run locally

Requirements: Node.js 20+ and the backend in `../../server`.

```powershell
cd client/vite-project
npm install
Copy-Item .env.example .env
npm run dev
```

By default, the app uses Indian restaurant mock data. For live mode, set `VITE_USE_MOCK=false`, `VITE_API_URL=http://localhost:5000/api/v1`, and `VITE_SOCKET_URL=http://localhost:5000`; start the server and seed its MongoDB database. Staff sign in at `/login` with the seeded accounts in the server README.

## Build

```powershell
npm run build
npm run preview
```

## Features

- INR-formatted menu with nine Indian food categories, food-type and spice indicators, search, price sorting and table QR banners.
- Public reservation flow with lunch/dinner half-hour slots and reservation-code lookup/cancellation.
- Waiter floor plan, live customer requests with accept/reject actions, order creation/additions, item instructions and GST billing with Cash/Card/UPI receipt flow.
- Kitchen KOT kanban with forward-only status updates, elapsed timers, station tags and real-time events.
- Admin dashboards, menu/category/table/staff/inventory management, QR codes and sales reports.
- Dark/light theme, EN/हिंदी headings, keyboard focus styling and responsive layouts.

All backend requests use the shared `{ success, data, message, errors }` API envelope, with JWT interception and Socket.IO authentication in live mode.
