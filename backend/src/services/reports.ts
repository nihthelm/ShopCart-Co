import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import type { OrderDoc } from "../models/Order.js";

const MIGRATIONS = new URL("../../migrations/", import.meta.url);
const MIGRATION_LOCK = 7_201_001; // any fixed number: stops two servers migrating at once

let pool: pg.Pool | undefined;
let ready: Promise<pg.Pool> | undefined;

const inTransaction = async <T>(from: pg.Pool, work: (client: pg.PoolClient) => Promise<T>) => {
  const client = await from.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
};

const migrate = (to: pg.Pool) =>
  inTransaction(to, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const { rows } = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.name));
    for (const name of (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).sort()) {
      if (applied.has(name)) continue;
      await client.query(await readFile(new URL(name, MIGRATIONS), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      logger.info({ name }, "Migration applied");
    }
  });

/** Connects on first use and brings the tables up to date. A failure is forgotten, so the next call tries again. */
const database = () => {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!pool) {
    // query_timeout as well, because connection poolers can ignore statement_timeout
    pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 3, connectionTimeoutMillis: 10_000, statement_timeout: 15_000, query_timeout: 20_000 });
    // Without this, a dropped idle connection would stop the server
    pool.on("error", (err) => logger.warn({ err }, "PostgreSQL connection lost"));
  }
  const current = pool;
  ready ??= migrate(current).then(() => current, (err: unknown) => { ready = undefined; throw err; });
  return ready;
};

const cents = (dollars: number | null | undefined) => Math.round((dollars ?? 0) * 100);

const MONTHLY = `
  WITH paid AS (
    SELECT date_trunc('month', paid_at AT TIME ZONE 'UTC') AS month, total_cents, customer_key,
           row_number() OVER (PARTITION BY customer_key ORDER BY paid_at, id) = 1 AS first_order
    FROM orders WHERE refunded_at IS NULL
  ),
  sales AS (
    SELECT month, sum(total_cents) AS cents, count(*) AS orders, count(*) FILTER (WHERE first_order) AS new_customers
    FROM paid GROUP BY month
  ),
  months AS (
    SELECT generate_series(min(month), date_trunc('month', now() AT TIME ZONE 'UTC'), interval '1 month') AS month FROM sales
  ),
  filled AS (
    SELECT month, coalesce(cents, 0) AS cents, coalesce(orders, 0) AS orders, coalesce(new_customers, 0) AS new_customers
    FROM months LEFT JOIN sales USING (month)
  ),
  compared AS (SELECT *, lag(cents) OVER (ORDER BY month) AS previous FROM filled)
  SELECT * FROM (
    SELECT to_char(month, 'YYYY-MM') AS month, (cents / 100.0)::float8 AS revenue, orders::int, new_customers::int AS "newCustomers",
           round(100.0 * (cents - previous) / nullif(previous, 0), 1)::float8 AS "growthPercent"
    FROM compared ORDER BY month DESC LIMIT 12
  ) latest ORDER BY month`;

const CUSTOMERS = `
  SELECT count(*)::int AS customers, count(*) FILTER (WHERE orders > 1)::int AS "repeatCustomers",
         coalesce(round(100.0 * count(*) FILTER (WHERE orders > 1) / nullif(count(*), 0), 1), 0)::float8 AS "repeatRatePercent",
         coalesce(round(avg(spent) / 100, 2), 0)::float8 AS "averageSpend"
  FROM (SELECT count(*) AS orders, sum(total_cents) AS spent FROM orders WHERE refunded_at IS NULL GROUP BY customer_key) per_customer`;

const COUPONS = `
  SELECT coupon_code AS code, count(*)::int AS orders, (sum(total_cents) / 100.0)::float8 AS revenue,
         (sum(discount_cents) / 100.0)::float8 AS discount, round(avg(total_cents) / 100, 2)::float8 AS "averageOrder",
         round(100.0 * count(*) / sum(count(*)) OVER (), 1)::float8 AS "sharePercent"
  FROM orders WHERE refunded_at IS NULL
  GROUP BY coupon_code ORDER BY coupon_code IS NULL, revenue DESC`;

export interface SalesReports {
  monthly: { month: string; revenue: number; orders: number; newCustomers: number; growthPercent: number | null }[];
  customers: { customers: number; repeatCustomers: number; repeatRatePercent: number; averageSpend: number };
  /** `code` is null for orders placed without a coupon. */
  coupons: { code: string | null; orders: number; revenue: number; discount: number; averageOrder: number; sharePercent: number }[];
}

export const reports = {
  get enabled() { return Boolean(env.DATABASE_URL); },

  /** Copies a paid or refunded order. Safe to repeat, and an older copy never replaces a newer one. */
  async copyOrder(order: OrderDoc) {
    if (order.paymentStatus === "unpaid") return;
    const refundedAt = order.paymentStatus === "refunded" ? order.refundedAt ?? order.updatedAt : null;
    await inTransaction(await database(), async (client) => {
      const { rowCount } = await client.query(
        `INSERT INTO orders (id, customer_key, payment_method, coupon_code, subtotal_cents, discount_cents, tax_cents, shipping_cents, total_cents, paid_at, refunded_at, source_updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO UPDATE SET refunded_at = excluded.refunded_at, source_updated_at = excluded.source_updated_at
         WHERE orders.source_updated_at <= excluded.source_updated_at`,
        [
          order.id, createHash("sha256").update(order.user).digest("hex"), order.paymentMethod, order.couponCode ?? null,
          cents(order.subtotal), cents(order.couponDiscount), cents(order.tax), cents(order.shipping), cents(order.totalAmount),
          order.paidAt ?? order.createdAt, refundedAt, order.updatedAt,
        ],
      );
      if (!rowCount) return;
      // What was bought never changes, so lines already there are left alone
      for (const [line, item] of order.items.entries()) {
        await client.query(
          "INSERT INTO order_items (order_id, line, product_id, name, price_cents, qty) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING",
          [order.id, line, String(item.productId), item.name, cents(item.price), item.qty],
        );
      }
    });
  },

  async read(): Promise<SalesReports> {
    const db = await database();
    const [monthly, customers, coupons] = await Promise.all([db.query(MONTHLY), db.query(CUSTOMERS), db.query(COUPONS)]);
    return { monthly: monthly.rows, customers: customers.rows[0], coupons: coupons.rows };
  },

  async close() {
    const closing = pool;
    pool = ready = undefined;
    await closing?.end();
  },
};
