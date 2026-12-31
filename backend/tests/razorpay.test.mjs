import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import request from "supertest";
import {
  app, Cart, clear, connect, Coupon, disconnect, makeProduct, makeRazorpayOrder,
  Order, Product, signedPayment, signedWebhook, tokenFor,
} from "./helpers/app.mjs";

let product;
beforeAll(connect);
beforeEach(async () => { await clear(); product = await makeProduct({ stock: 10 }); });
afterAll(disconnect);

const verify = (user, body) =>
  request(app).post("/payments/razorpay/verify").set("Authorization", tokenFor(user)).send(body);
const captured = (rzpOrderId, paymentId, extra = {}) => ({
  event: "payment.captured",
  payload: { payment: { entity: { id: paymentId, order_id: rzpOrderId, ...extra } } },
});
const webhook = ({ body, signature }) =>
  request(app).post("/payments/razorpay/webhook")
    .set("Content-Type", "application/json").set("x-razorpay-signature", signature).send(body);
const stock = async () => (await Product.findById(product._id)).stock;
const status = async (order) => (await Order.findById(order._id)).paymentStatus;

test("a genuine payment marks its own order paid", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  await Cart.create({ user: "sam", items: [{ productId: product._id, qty: 2 }] });

  const res = await verify("sam", { ...signedPayment("order_A", "pay_1"), orderId: order._id });

  expect(res.status).toBe(200);
  expect(await status(order)).toBe("paid");
  expect(await stock()).toBe(8);
  expect(await Cart.countDocuments()).toBe(0);
});

test("a payment for one order can't mark another order paid", async () => {
  await makeRazorpayOrder("sam", product, "order_cheap");
  const expensive = await makeRazorpayOrder("sam", product, "order_expensive");

  const res = await verify("sam", { ...signedPayment("order_cheap", "pay_1"), orderId: expensive._id });

  expect(res.status).toBe(400);
  expect(await status(expensive)).toBe("unpaid");
});

test("a customer can't confirm someone else's order", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  const res = await verify("mallory", { ...signedPayment("order_A", "pay_1"), orderId: order._id });
  expect(res.status).toBe(404);
  expect(await status(order)).toBe("unpaid");
});

test("a forged or missing signature is rejected", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  const forged = { ...signedPayment("order_A", "pay_1"), razorpay_signature: "0".repeat(64) };
  expect((await verify("sam", { ...forged, orderId: order._id })).status).toBe(400);
  expect((await verify("sam", { orderId: order._id })).status).toBe(400);
  expect(await status(order)).toBe("unpaid");
});

test("stock and coupon use change once when the webhook arrives before the browser", async () => {
  await Coupon.create({ code: "SAVE", type: "fixed", value: 5, createdBy: "admin" });
  const order = await makeRazorpayOrder("sam", product, "order_A", { couponCode: "SAVE" });

  expect((await webhook(signedWebhook(captured("order_A", "pay_1")))).status).toBe(200);
  expect(await stock()).toBe(8);
  expect((await verify("sam", { ...signedPayment("order_A", "pay_1"), orderId: order._id })).status).toBe(200);

  expect(await stock()).toBe(8);
  expect((await Coupon.findOne({ code: "SAVE" })).usedCount).toBe(1);
});

test("stock changes once when webhook and browser arrive together", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  const event = signedWebhook(captured("order_A", "pay_1"));
  const body = { ...signedPayment("order_A", "pay_1"), orderId: order._id };

  await Promise.all([webhook(event), verify("sam", body), webhook(event), verify("sam", body)]);

  expect(await stock()).toBe(8);
});

test("the webhook is checked against the exact bytes that were sent", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  const { createHmac } = await import("node:crypto");
  const body = JSON.stringify(captured("order_A", "pay_1"), null, 2); // same data, different spacing
  const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");

  expect((await webhook({ body, signature })).status).toBe(200);
  expect(await status(order)).toBe("paid");
});

test("a payment made outside the shop never touches an order", async () => {
  const stripeOrder = await makeRazorpayOrder("sam", product, undefined, { paymentMethod: "card" });

  expect((await webhook(signedWebhook(captured(undefined, "pay_link")))).status).toBe(200);

  expect(await status(stripeOrder)).toBe("unpaid");
});

test("webhooks are refused when no webhook secret is set", async () => {
  const order = await makeRazorpayOrder("sam", product, "order_A");
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  try {
    const res = await webhook({ body: JSON.stringify(captured("order_A", "pay_1")), signature: "anything" });
    expect(res.status).toBeGreaterThanOrEqual(400);
  } finally { process.env.RAZORPAY_WEBHOOK_SECRET = secret; }
  expect(await status(order)).toBe("unpaid");
});
