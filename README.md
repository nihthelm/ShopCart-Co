# ShopCart Co.

[![CI](https://github.com/nihthelm/ShopCart-Co/actions/workflows/ci.yml/badge.svg)](https://github.com/nihthelm/ShopCart-Co/actions/workflows/ci.yml)

A full-stack online shop: browse, fill a cart, pay with Stripe or Razorpay in test mode, and get an invoice. It has an admin dashboard with sales reports.

**[Open the shop](https://shopcart-co.onrender.com)**. It runs on free hosting, so the first visit can take up to a minute to load products.

- **Admin dashboard:** choose **Look around the admin dashboard** on the [sign-in page](https://shopcart-co.onrender.com/login). It's read-only, needs no account and hides customer details.
- **Paying:** create an account, then use card `4242 4242 4242 4242` with any future date and any CVC. No real money moves and nothing is delivered.

![The shop page, with category, price and stock filters](docs/shop.jpg)

| Admin dashboard | Product page on a phone |
|---|---|
| ![Admin dashboard with charts of orders and revenue](docs/admin.jpg) | ![A product page at phone width](docs/phone.jpg) |

## What it does

**Customers** can search, sort and filter products, fill a cart before signing in, use coupons, save addresses and a wishlist, follow their orders, cancel for a refund, download invoices and review what they've received.

**Admins** can manage products and photos, move orders along and refund them, run coupons, disable accounts, and see monthly growth, repeat customers and coupon results.

## How it works

```mermaid
flowchart LR
  Site["Site<br/>React, Tailwind"] -->|/api| API["API<br/>Express, TypeScript"]
  Pay["Stripe and Razorpay"] -->|signed webhooks| API
  API -->|refunds| Pay
  API <--> Mongo[("MongoDB<br/>shop and job queue")]
  Mongo --> Worker["Background worker"]
  Worker --> PG[("PostgreSQL<br/>sales reports")]
  Worker --> S3["Amazon S3<br/>invoices"]
  Worker --> Mail["Order emails"]
```

The worker runs inside the API process. MongoDB is the source of truth, and PostgreSQL holds a copy of paid orders for reporting.

### Decisions worth a look

| Problem | Approach | Code |
|---|---|---|
| Two people buy the last item | Checkout takes stock with one conditional update inside a transaction, and holds it for 30 minutes. In a test, 50 simultaneous checkouts for 10 units sell exactly 10. | [orders.ts](backend/src/services/orders.ts), [test](backend/tests/stock.test.ts) |
| The browser and a webhook report the same payment | Both call one function, and only the first call changes the order. Repeated webhook events are ignored. | [orders.ts](backend/src/services/orders.ts), [test](backend/tests/payments.test.ts) |
| Payment arrives after the hold ran out | The items are taken again if they're still there. Otherwise the payment is refunded. | [orders.ts](backend/src/services/orders.ts) |
| The site and the API disagree on a total | Only the API works out prices, in whole cents. The site shows what it returns. | [pricing.ts](backend/src/services/pricing.ts) |
| S3, email or PostgreSQL is down during checkout | Follow-up jobs are saved in the same transaction as the order, then retried with growing pauses. Checkout never waits for them. | [outbox.ts](backend/src/services/outbox.ts), [test](backend/tests/reports.test.ts) |
| A login token is stolen | Access tokens last 15 minutes. Refresh tokens change on every use, are stored only as hashes, and reusing an old one ends that session. | [sessions.ts](backend/src/services/sessions.ts), [test](backend/tests/auth.test.ts) |

## Built with

| Part | Tools |
|---|---|
| Site | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts |
| API | Node.js, Express 5, TypeScript, Zod, Mongoose, pino |
| Data | MongoDB, PostgreSQL, Amazon S3, Cloudinary |
| Payments | Stripe, Razorpay |
| Tests and delivery | Vitest, Supertest, Playwright, Docker, GitHub Actions, Render, Sentry |

## Run it

With [Docker](https://docs.docker.com/get-started/get-docker/), this starts the whole shop with its databases, a stand-in for S3 and the demo catalogue:

```bash
git clone https://github.com/nihthelm/ShopCart-Co.git
cd ShopCart-Co
docker compose up --build
```

Open http://localhost:8080. To try payments, put your own Stripe or Razorpay **test** keys in a `.env` file beside `docker-compose.yml`. The names are in [backend/.env.example](backend/.env.example), plus `VITE_STRIPE_PUBLISHABLE_KEY` for the card form.

<details>
<summary>Without Docker</summary>

You need Node.js 22 or newer and a MongoDB replica set, such as a free MongoDB Atlas cluster or a local set of one. Transactions don't work without one.

```bash
# API, at http://localhost:3500
cd backend
cp .env.example .env    # set MONGODB_URI and the two token secrets
npm ci
npm run seed            # add "-- --remote" if the database isn't on this computer
npm run dev

# Site, at http://localhost:5173, in another terminal
cd frontend
cp .env.example .env
npm ci
npm run dev
```

Payments, photos, email, reports, invoices and error alerts each switch on when their settings are filled in.

</details>

## Tests

| What | How to run |
|---|---|
| 118 API tests on real, temporary MongoDB and PostgreSQL servers | `npm test` in `backend`. PostgreSQL must be installed; `PG_BIN` can point to its `bin` folder. |
| Browser tests on desktop and phone sizes | `npm ci`, then `npm test` in `e2e`, with Docker running the shop. Uses your installed Chrome. |

GitHub Actions runs these on every pull request, along with lint, type checks and the Docker build. The live shop updates only after they pass on `main`.

## Folders

```text
backend/    API: routes, services, payment gateways, SQL migrations, seed script, tests
frontend/   Site: pages by feature, shared components, API client
e2e/        Browser tests
```

[CHANGES.md](CHANGES.md) records what changed and how it was tested, and [PLAN.md](PLAN.md) tracks progress. Product photos are CC0, credited in [catalogue.json](backend/scripts/catalogue.json).
