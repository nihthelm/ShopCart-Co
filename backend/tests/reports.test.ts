import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { env } from "../src/config/env.js";
import { completeRefund, finalizePaidOrder } from "../src/services/orders.js";
import { runOutbox } from "../src/services/outbox.js";
import { reports, type SalesReports } from "../src/services/reports.js";
import { ADMIN, as, clear, connect, disconnect, mongoose, Order, OutboxJob } from "./helpers/app.js";
import { startPostgres } from "./helpers/postgres.js";

let server: Awaited<ReturnType<typeof startPostgres>> | undefined;
let sql: pg.Pool;
let url: string;

beforeAll(async () => {
  server = await startPostgres(); // first, so it is stopped even if MongoDB fails to connect
  url = server.url;
  sql = new pg.Pool({ connectionString: url });
  await connect();
});
beforeEach(async () => {
  await clear();
  env.DATABASE_URL = url;
  await reports.close();
  await sql.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
});
afterAll(async () => {
  await Promise.all([reports.close(), sql.end(), disconnect()]);
  await server?.stop();
});

const NOW = new Date();
/** The 10th of a month, counted back from this one. */
const month = (ago: number) => new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - ago, ago ? 10 : 1));
const name = (ago: number) => month(ago).toISOString().slice(0, 7);

const makeOrder = (user: string, total: number, fields: object = {}) =>
  Order.create({
    user, items: [{ productId: new mongoose.Types.ObjectId(), name: "Desk lamp", price: total, qty: 1 }],
    subtotal: total, totalAmount: total, status: "processing", paymentStatus: "paid", paidAt: NOW, ...fields,
  });
const count = async (table: string) => Number((await sql.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

test("a paid order reaches PostgreSQL once, however often it is copied", async () => {
  const order = await makeOrder("sam", 19.99, { status: "pending", paymentStatus: "unpaid", stockReserved: true });
  await Promise.all([finalizePaidOrder(order._id, "pi_1"), finalizePaidOrder(order._id, "pi_1")]);
  expect(await OutboxJob.countDocuments({ event: "paid" })).toBe(3);

  await Promise.all([runOutbox(), runOutbox()]); // two servers at once
  const paid = (await Order.findById(order._id))!;
  await Promise.all([reports.copyOrder(paid), reports.copyOrder(paid)]);

  const { rows } = await sql.query("SELECT total_cents, customer_key, refunded_at FROM orders");
  expect(rows).toEqual([{ total_cents: 1999, customer_key: expect.stringMatching(/^[0-9a-f]{64}$/), refunded_at: null }]);
  expect(await count("order_items")).toBe(1);
});

test("a refund updates the copy, and an older copy arriving late doesn't undo it", async () => {
  const order = await makeOrder("sam", 40);
  const old = (await Order.findById(order._id))!;
  await reports.copyOrder(old);
  await completeRefund(order._id);
  expect(await runOutbox()).toBe(1);
  await reports.copyOrder(old);

  expect((await sql.query("SELECT refunded_at FROM orders")).rows[0].refunded_at).toBeInstanceOf(Date);
  expect((await reports.read()).monthly).toEqual([]);
});

test("the reports add up", async () => {
  await Promise.all([
    makeOrder("ana", 100, { paidAt: month(3) }),
    makeOrder("ben", 100, { paidAt: month(3), couponCode: "WELCOME10", couponDiscount: 10 }),
    // nothing two months ago
    makeOrder("ana", 50, { paidAt: month(1) }),
    makeOrder("ana", 60, { couponCode: "WELCOME10", couponDiscount: 6 }),
    makeOrder("cat", 15),
    makeOrder("dan", 999, { paymentStatus: "refunded", status: "refunded" }),
  ].map(async (made) => reports.copyOrder(await made)));

  const { status, body } = await as("boss", ADMIN).get("/admin/reports");
  expect(status).toBe(200);
  const { monthly, customers, coupons } = body as SalesReports;
  expect(monthly).toEqual([
    { month: name(3), revenue: 200, orders: 2, newCustomers: 2, growthPercent: null },
    { month: name(2), revenue: 0, orders: 0, newCustomers: 0, growthPercent: -100 },
    { month: name(1), revenue: 50, orders: 1, newCustomers: 0, growthPercent: null },
    { month: name(0), revenue: 75, orders: 2, newCustomers: 1, growthPercent: 50 },
  ]);
  expect(customers).toEqual({ customers: 3, repeatCustomers: 1, repeatRatePercent: 33.3, averageSpend: 108.33 });
  expect(coupons).toEqual([
    { code: "WELCOME10", orders: 2, revenue: 160, discount: 16, averageOrder: 80, sharePercent: 40 },
    { code: null, orders: 3, revenue: 165, discount: 0, averageOrder: 55, sharePercent: 60 },
  ]);
});

test("checkout works while PostgreSQL is down, and the copy catches up", async () => {
  env.DATABASE_URL = "postgresql://test@127.0.0.1:1/postgres";
  const order = await makeOrder("sam", 25, { status: "pending", paymentStatus: "unpaid", stockReserved: true });
  await finalizePaidOrder(order._id, "pi_1");
  expect((await Order.findById(order._id))!.paymentStatus).toBe("paid");
  await runOutbox();

  const waiting = (await OutboxJob.findOne({ job: "report" }))!;
  expect(waiting).toMatchObject({ attempts: 1, doneAt: undefined });
  expect(waiting.runAt.getTime()).toBeGreaterThan(Date.now());
  expect((await as("boss", ADMIN).get("/admin/reports")).status).toBe(503);

  await reports.close();
  env.DATABASE_URL = url;
  await OutboxJob.updateOne({ _id: waiting._id }, { runAt: new Date() });
  await runOutbox();
  expect(await count("orders")).toBe(1);
});

test("two servers starting together set up the tables once", async () => {
  // Two copies of the module, each with its own connections, as two servers would have
  const start = async () => {
    vi.resetModules();
    (await import("../src/config/env.js")).env.DATABASE_URL = url;
    return (await import("../src/services/reports.js")).reports;
  };
  const servers = [await start(), await start()];
  expect(servers[0]).not.toBe(servers[1]);
  await Promise.all(servers.map((s) => s.read()));
  await Promise.all(servers.map((s) => s.close()));
  expect(await count("schema_migrations")).toBe(1);
});

test("customers can't open the reports, and an unset database is reported as off", async () => {
  expect((await as("sam").get("/admin/reports")).status).toBe(403);
  env.DATABASE_URL = undefined;
  expect((await as("demo", [2001, 3001]).get("/admin/reports")).body).toEqual({ enabled: false });
});
