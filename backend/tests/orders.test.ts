import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { ORDER_STATUSES, type OrderStatus } from "../src/models/Order.js";
import { ADMIN, as, clear, connect, disconnect, fakeGateways, makeProduct, makeShopper, Order, Product } from "./helpers/app.js";

beforeAll(connect);
beforeEach(async () => { await clear(); fakeGateways(); });
afterAll(disconnect);

const makeOrder = async (status: OrderStatus, paymentStatus: "unpaid" | "paid" | "refunded" = "paid") => {
  const product = await makeProduct();
  return Order.create({
    user: "sam", items: [{ productId: product._id, name: "Desk lamp", price: 50, qty: 1 }],
    subtotal: 50, totalAmount: 59.99, status, paymentStatus, transactionId: "pi_1",
  });
};

test("an order can't be created without going through payment", async () => {
  const product = await makeProduct();
  await makeShopper("sam", product._id);
  expect((await as("sam").post("/orders", {})).status).toBe(404);
  expect(await Order.countDocuments()).toBe(0);
});

const allowed: Record<OrderStatus, OrderStatus[]> = {
  pending: ["cancelled"], // "processing" also needs payment
  processing: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};
const moves = ORDER_STATUSES.flatMap((from) => ORDER_STATUSES.map((to) => ({ from, to, ok: allowed[from].includes(to) })));

test.each(moves)("admin moves $from to $to: allowed $ok", async ({ from, to, ok }) => {
  const order = await makeOrder(from, from === "pending" ? "unpaid" : "paid");
  const res = await as("boss", ADMIN).patch(`/admin/orders/${order.id}/status`, { status: to });
  expect(res.status).toBe(ok ? 200 : 400);
  expect((await Order.findById(order.id))!.status).toBe(ok ? to : from);
});

test("reviews need a delivered order, and each customer gets one per product", async () => {
  const order = await makeOrder("shipped");
  const url = `/products/${order.items[0]!.productId}/reviews`;
  await makeShopper("sam", order.items[0]!.productId);
  expect((await as("sam").post(url, { rating: 5 })).status).toBe(403);
  await Order.updateOne({ _id: order._id }, { status: "delivered" });

  const replies = await Promise.all([5, 1, 3].map((rating) => as("sam").post(url, { rating })));

  expect(replies.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  const product = (await Product.findById(order.items[0]!.productId))!;
  expect(product.ratingCount).toBe(1);
  expect(product.ratingAvg).toBe(product.reviews[0]!.rating);
});

test("one analytics request returns revenue, top products and low stock", async () => {
  await makeOrder("processing");
  await makeOrder("cancelled", "refunded");
  await Product.updateMany({}, { stock: 3 });
  const { body } = await as("boss", ADMIN).get("/admin/analytics?days=7");
  expect(body.dailyRevenue).toMatchObject([{ revenue: 59.99, orders: 1 }]);
  expect(body.topProducts).toMatchObject([{ name: "Desk lamp", unitsSold: 1, revenue: 50 }]);
  expect(body.lowStock).toHaveLength(2);
  expect((await as("sam").get("/admin/analytics")).status).toBe(403);
});
