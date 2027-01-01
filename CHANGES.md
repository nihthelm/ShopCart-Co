# Changes

Newest first.

## Phase 5: Docker, CI and release (2027-01-01)

- `docker compose up --build` starts the whole shop at http://localhost:8080 with MongoDB, PostgreSQL, a stand-in for S3 and the demo catalogue. The API and site run as ordinary users, and the site serves the API from its own address.
- GitHub Actions runs type checks, lint, the API tests and both builds on every pull request, then browser tests against the Docker setup.
- Browser tests cover browsing, a guest cart through to checkout, sign-in by email and the demo admin, on desktop and phone sizes.
- `render.yaml` describes the real services, and there are sample settings files for both parts.
- `/health` also shows the running version and the visitor's address as the API sees it.
- Requests that the site forwards to the API are matched to the right visitor, so request limits work the same on both addresses.
- Unexpected errors in the API or the site can be sent to Sentry. Reports hold the error, the route and the request ID, but no addresses, cookies, passwords or reset tokens. It stays off until a DSN is set.
- The live site now serves the API from its own address, so the login cookie is first-party. The cookie is also `SameSite=Lax`, so other sites can't send it with their requests.
- The README is rewritten to match the code, with pictures, a diagram and steps to run the shop.
- Product lists have a heading for screen readers, and there is a `robots.txt`.
- The demo catalogue grows from 37 to 279 products, 45 to 49 in each category. Every photo is CC0 and credited. The seed script reuses photos that are already uploaded.
- Each screen downloads product photos in the size it needs, already cropped. Twelve product photos on a phone take 123 KB instead of 217 KB.

Tested: all three checks pass on GitHub, including 8 browser tests. 118 API tests, two of them against a stand-in for Sentry. On the live site, test errors reach Sentry, and signing in, staying signed in and signing out work in Chrome with third-party cookies blocked.

Lighthouse on the shop page, before the rebuild and now (phone settings, both versions on one computer with the same catalogue, median of 3 runs):

| | Before | Now |
|---|---|---|
| Performance | 80 | 93 |
| Accessibility | 90 | 100 |
| Largest photo shown after | 5.2 s | 3.0 s |
| Downloaded | 2,708 KB | 442 KB |

The live shop page scores 89 for performance and 100 for accessibility.

## After phase 4: Sign-in and cart (2027-01-01)

- People can sign in with their email or their username.
- Products in the shop show how many are in the cart, with buttons to add or remove one. The product page shows it too.
- The number changes as soon as it's pressed, and quick presses are saved in order, so none are lost on a slow connection.

Tested: 115 API tests, 12 checks in Chrome with a slowed connection, and the full run from guest cart to a test payment and refund.

## Phase 4: Reports and invoices (2027-01-01)

**After an order is paid**
- The order and its follow-up jobs are saved in one MongoDB transaction. A worker then copies the order to PostgreSQL, makes its invoice and emails a confirmation, so checkout never waits for any of them.
- Failed jobs are tried again with growing pauses. Each one can safely run twice, and two servers can share the queue.
- PostgreSQL, S3 and email are each optional. Jobs for a service that isn't set up wait until it is.

**Reports**
- A new Reports page in the admin area shows revenue and growth by month, new and repeat customers, and coupon results. The figures come from SQL, and refunded orders are left out.
- PostgreSQL holds no names, emails or addresses, only a hash for each customer.
- `npm run reports:backfill` copies orders placed before this existed.

**Invoices**
- Paid orders get a PDF invoice in a private S3 bucket. Customers download it from the order page through a link that lasts five minutes.

**Other**
- Email can be sent over HTTPS through Brevo, because some hosts block the ports SMTP uses. SMTP still works where it is allowed.
- The seed script uploads every photo before it changes the database.
- `/health` shows how many proxies a request came through, and the default on Render now matches it, so request limits count each visitor separately.

Tested: 114 API tests, including a real PostgreSQL server and a stand-in for S3, plus a run in Chrome on the built app. The real S3 bucket accepts files, opens them only through a signed link and refuses everything else. Orders on the live shop have produced their invoice, confirmation email and report entry.

## Phase 3: Frontend rebuild (2026-12-31)

**Shopping**
- New design built with Tailwind CSS and a small set of shared components. Every page fits a phone screen.
- New home page. The shop can be sorted and filtered by category, price and stock, and search matches part of a word. Filters are kept in the address, so a filtered page can be shared.
- Guests can fill a cart before signing in. It moves to their account when they do.
- Checkout has its own address form, and totals come only from the API. Stripe or Razorpay is downloaded only when it's chosen.
- Order pages show progress and let customers cancel. A paid order is refunded.

**Admin**
- The dashboard has working charts, with a table view of the same figures.
- Orders can be shipped, delivered or refunded. Users are paged and searchable.
- A read-only demo admin can look around with customer details hidden.

**Code**
- One API client renews expired sessions, and TanStack Query handles loading and caching.
- Pages other than the home page are downloaded when first opened.
- Upgraded to React 19 and Vite 8. `npm audit` reports no known vulnerabilities, and lint runs again.

**Catalogue**
- `npm run seed` adds 37 products, two coupons and the demo admin. It is safe to run again and asks for a flag before touching a database that isn't local. The photos are CC0, and each one is credited in `backend/scripts/catalogue.json`.

Tested: 99 API tests, plus a run in Chrome from guest cart to payment, refund, demo admin and admin tasks, and a width check of 13 pages at phone size.

## Phase 2: Backend in TypeScript (2026-12-31)

**Code**
- The backend is strict TypeScript on Express 5. Every route checks its input with Zod before any other code runs.
- Totals are worked out in one place, `services/pricing.ts`, in whole cents. `POST /checkout/quote` returns them to the site.
- Outdated packages were upgraded, and code that was never used was removed.

**Stock and payments**
- Checkout holds stock for 30 minutes. The check and the change are a single database update inside a transaction. In a test, 50 simultaneous checkouts for 10 units sell exactly 10.
- Stock goes back if a payment fails, the hold runs out, or a paid order is cancelled before shipping.
- Cancelling a paid order refunds it through Stripe or Razorpay. A payment that arrives after the items have sold out is refunded.
- Repeated webhook events are ignored.
- Checkout needs a delivery address.

**Accounts**
- Each device has its own session. Refresh tokens change on every use and only their hashes are stored. Using an old one ends that session.
- Resetting a password or disabling an account ends all of its sessions.
- Sign-up asks for an email, so password resets can reach every new account.
- Reloading keeps admin access, and an expired token is renewed without interrupting the page.

**Operations**
- Structured logs with a request ID that is also returned in error replies.
- `/health/ready` reports whether the database can be reached.
- Rate limits on sign-up, login, password reset, token refresh and price quotes.

**Deploying:** the API now has a build step. Build with `npm ci --include=dev && npm run build`, start with `node dist/server.js`.

Tested: 93 automated tests, plus a run through sign-up, checkout, a Stripe test payment and a refund in Chrome.

## Stripe card form (2026-12-31)

- The card form now loads every time checkout is opened, not only on the first visit.
- Files: `Checkout.tsx`.
- Tested in Chrome: first visit, second visit, and switching between payment methods.

## Phase 1: Stability and payments (2026-12-31)

**Stability**
- The server answers bad input with a 400 and keeps running. Errors in async route handlers now reach the error handler.
- In production, a server error no longer returns its internal message.
- Files: `app.js`, `middleware/errorHandler.js`, `utils/isText.js`, and the auth controllers.
- Tested: `tests/server-stability.test.ts` runs the real server as a separate process.

**Payments**
- Orders are created only by the payment routes.
- A payment confirmation must match its own order and customer.
- The browser and the webhook share one completion step, so stock, coupon use and the cart change once, whichever arrives first.
- Webhook signatures are checked against the exact bytes received. Webhooks are refused until `RAZORPAY_WEBHOOK_SECRET` is set.
- Files: `controllers/payment.controller.js`, `controllers/order.controller.js`, `models/Order.js`, and the payment and order routes.
- Tested: `tests/payments.test.ts`, `tests/orders.test.ts`.

**Currency**
- Shop prices are in USD, so Razorpay is now sent the converted rupee amount. Checkout shows it before payment, and the rate is saved on the order. Set `USD_INR_RATE` to change the rate (default 92.5).
- Files: `utils/currency.js`, `controllers/payment.controller.js`, `Checkout.tsx`, `render.yaml`.
- Tested: `tests/currency.test.ts`, a real order in Razorpay test mode, and checkout opened in Chrome.

**Tooling**
- The backend lockfile matches `package.json` again, so `npm ci` works.
- Added Vitest and Supertest. Tests start their own temporary MongoDB and refuse any database that isn't local.
- Request logs go to the console only, and `backend/logs/` is git-ignored.
