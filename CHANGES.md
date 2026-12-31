# Changes

Newest first. Each entry says what changed, why, which files, and how it was tested.

## Stripe card form (2026-12-31)

- The card form now loads every time checkout is opened, not only on the first visit.
- Files: `Checkout.tsx`.
- Tested in Chrome: first visit, second visit, and switching between payment methods.

## Phase 1: Urgent fixes (2026-12-31)

**Stability**
- The server answers bad input with a 400 and keeps running. Errors in async route handlers now reach the error handler.
- In production, a server error no longer returns its internal message.
- Files: `app.js`, `middleware/errorHandler.js`, `utils/isText.js`, and the auth controllers.
- Tested: `tests/server-stability.test.mjs` runs the real server as a separate process.

**Payments**
- Orders are created only by the payment routes. The older direct route is gone.
- A payment confirmation must match its own order and customer.
- The browser and the webhook share one completion step, so stock, coupon use and the cart change once, whichever arrives first.
- Webhook signatures are checked against the exact bytes received. Webhooks are refused until `RAZORPAY_WEBHOOK_SECRET` is set.
- Files: `controllers/payment.controller.js`, `controllers/order.controller.js`, `models/Order.js`, and the payment and order routes.
- Tested: `tests/razorpay.test.mjs`, `tests/orders.test.mjs`.

**Currency**
- Shop prices are in USD, so Razorpay is now sent the converted rupee amount. Checkout shows it before payment, and the rate is saved on the order. Set `USD_INR_RATE` to change the rate (default 92.5).
- Files: `utils/currency.js`, `controllers/payment.controller.js`, `Checkout.tsx`, `render.yaml`.
- Tested: `tests/currency.test.mjs`, a real order in Razorpay test mode, and checkout opened in Chrome.

**Tooling**
- The backend lockfile matches `package.json` again, so `npm ci` works.
- Added Vitest and Supertest. Tests start their own temporary MongoDB and refuse any database that isn't local.
- Request logs go to the console only, and `backend/logs/` is git-ignored.
