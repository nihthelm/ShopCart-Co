# Plan

<!-- progress:start -->
```text
Overall                         ██░░░░░░░░░░░░░░░░░░  14%   7 of 47 tasks

Phase 1  Stability and payments ████████████████████ 100%   Done
Phase 2  Backend in TypeScript  ░░░░░░░░░░░░░░░░░░░░   0%   Not started
Phase 3  Frontend rebuild       ░░░░░░░░░░░░░░░░░░░░   0%   Not started
Phase 4  Reports and invoices   ░░░░░░░░░░░░░░░░░░░░   0%   Not started
Phase 5  Docker, CI and release ░░░░░░░░░░░░░░░░░░░░   0%   Not started
```
<!-- progress:end -->

Tasks are ticked once their tests or checks pass. Details are in [CHANGES.md](CHANGES.md).

## Phase 1: Stability and payments

- [x] Repair the backend lockfile so `npm ci` works
- [x] Test setup on a throwaway local database that refuses remote hosts
- [x] Server stays up when it receives bad input
- [x] Orders are created only through the payment flow
- [x] Payment confirmation is tied to its order and customer
- [x] Razorpay charges the converted rupee amount, shown before paying
- [x] Server logs are no longer committed

## Phase 2: Backend in TypeScript

- [ ] Convert `backend/src` to strict TypeScript
- [ ] Express 5 and patched dependencies
- [ ] One pricing module and `POST /checkout/quote`
- [ ] Stock reserved at checkout and released on expiry, failure or cancellation
- [ ] One order-completion path shared by the browser callback and webhooks
- [ ] Webhook signatures checked on the raw body, repeated events ignored
- [ ] Cancelling a paid order refunds it and restocks
- [ ] Per-device sessions with hashed, rotating refresh tokens
- [ ] Zod validation on every route
- [ ] Rate limits, security headers, structured logs, safe error messages
- [ ] Email collected at sign-up
- [ ] Unused code removed
- [ ] Request IDs on logs and errors, and a readiness check

## Phase 3: Frontend rebuild

- [ ] Tailwind set up with design tokens and shared components
- [ ] One API client with a single shared token refresh; roles kept on reload
- [ ] Home page, header, footer and mobile navigation
- [ ] Product list: sort, price and stock filters, partial-word search
- [ ] Product page with gallery and reviews
- [ ] Guest cart that merges at login
- [ ] Checkout: address entry, server-side totals, payment scripts loaded on selection
- [ ] Order confirmation, history and detail pages
- [ ] Account pages: sign-up, login, password reset, profile, wishlist
- [ ] Admin: products, orders with refunds, coupons, paginated users
- [ ] Admin charts working
- [ ] Read-only demo admin with customer details masked
- [ ] Pages lazy-loaded, usable on phones and by keyboard
- [ ] Seed script with a realistic catalogue

## Phase 4: Reports and invoices

- [ ] Outbox records saved in the same transaction as the order
- [ ] Worker copies orders to PostgreSQL and is safe to repeat
- [ ] SQL reports: monthly growth, repeat customers, coupon results
- [ ] Invoice PDFs in private S3 storage with expiring links
- [ ] Order confirmation email

## Phase 5: Docker, CI and release

- [ ] Dockerfiles and `docker-compose.yml`
- [ ] GitHub Actions: lint, type check, tests, build, Docker build
- [ ] `render.yaml` matches the real services, API served from the site's own address
- [ ] Browser tests on phone and desktop sizes
- [ ] Error tracking and alerts with Sentry, uptime check
- [ ] README rewritten, `.env.example` added
- [ ] GitHub description and topics updated
- [ ] Live site checked after release, with before and after Lighthouse scores
