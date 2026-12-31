import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { env } from "../src/config/env.js";
import { releaseExpiredOrders } from "../src/services/orders.js";
import {
  as, captured, Cart, clear, connect, Coupon, disconnect, fakeGateways, makeProduct, makeShopper,
  Order, Product, razorpayEvent, signedPayment, stripeEvent,
} from "./helpers/app.js";

let product: Awaited<ReturnType<typeof makeProduct>>;
let fakes: ReturnType<typeof fakeGateways>;
beforeAll(connect);
beforeEach(async () => { await clear(); fakes = fakeGateways(); product = await makeProduct({ stock: 10 }); });
afterEach(() => { env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET; });
afterAll(disconnect);

const stock = async () => (await Product.findById(product._id))!.stock;
const reload = async (id: string) => (await Order.findById(id))!;
const start = async (user: string, gateway: "stripe/create-intent" | "razorpay/create-order", extra = {}) => {
  const res = await as(user).post(`/payments/${gateway}`, { ...(await makeShopper(user, product._id, 2)), ...extra });
  expect(res.status).toBe(200);
  return res.body as { orderId: string; rzpOrderId: string };
};
const verify = (user: string, orderId: string, payment: object) => as(user).post("/payments/razorpay/verify", { orderId, ...payment });

describe("Razorpay confirmation", () => {
  test("a genuine payment completes its own order", async () => {
    const { orderId, rzpOrderId } = await start("sam", "razorpay/create-order");
    expect((await verify("sam", orderId, signedPayment(rzpOrderId, "pay_1"))).status).toBe(200);
    expect(await reload(orderId)).toMatchObject({ paymentStatus: "paid", status: "processing", transactionId: "pay_1", chargeCurrency: "INR", exchangeRate: 90 });
    expect(await stock()).toBe(8);
    expect(await Cart.countDocuments()).toBe(0);
  });

  test("a payment for one order can't complete another", async () => {
    const mine = await start("sam", "razorpay/create-order");
    const other = await start("kim", "razorpay/create-order");
    expect((await verify("sam", mine.orderId, signedPayment(other.rzpOrderId, "pay_1"))).status).toBe(400);
    expect((await verify("sam", other.orderId, signedPayment(other.rzpOrderId, "pay_1"))).status).toBe(404);
    expect(await Order.countDocuments({ paymentStatus: "paid" })).toBe(0);
  });

  test("a forged or missing signature is refused", async () => {
    const { orderId, rzpOrderId } = await start("sam", "razorpay/create-order");
    expect((await verify("sam", orderId, { ...signedPayment(rzpOrderId, "pay_1"), razorpay_signature: "0".repeat(64) })).status).toBe(400);
    expect((await verify("sam", orderId, {})).status).toBe(400);
    expect((await reload(orderId)).paymentStatus).toBe("unpaid");
  });

  test("webhook and browser arriving together count once", async () => {
    await Coupon.create({ code: "SAVE", type: "fixed", value: 5, createdBy: "admin" });
    const { orderId, rzpOrderId } = await start("sam", "razorpay/create-order", { couponCode: "SAVE" });
    const payment = signedPayment(rzpOrderId, "pay_1");
    const replies = await Promise.all([captured(rzpOrderId, "pay_1"), verify("sam", orderId, payment), captured(rzpOrderId, "pay_1"), verify("sam", orderId, payment)]);
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await stock()).toBe(8);
    expect((await Coupon.findOne({ code: "SAVE" }))!.usedCount).toBe(1);
  });
});

describe("webhooks", () => {
  test("Razorpay's signature is checked against the exact bytes sent", async () => {
    const { orderId, rzpOrderId } = await start("sam", "razorpay/create-order");
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: rzpOrderId } } } }, null, 2);
    const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(body).digest("hex");
    expect((await captured(rzpOrderId, "pay_1", { body: `${body} `, signature })).status).toBe(400);
    expect((await captured(rzpOrderId, "pay_1", { body, signature })).status).toBe(200);
    expect((await reload(orderId)).paymentStatus).toBe("paid");
  });

  test("they are refused when no secret is set", async () => {
    const { orderId, rzpOrderId } = await start("sam", "razorpay/create-order");
    env.RAZORPAY_WEBHOOK_SECRET = undefined;
    expect((await captured(rzpOrderId, "pay_1")).status).toBe(503);
    expect((await reload(orderId)).paymentStatus).toBe("unpaid");
  });

  test("a payment made outside the shop never touches an order", async () => {
    const { orderId } = await start("sam", "stripe/create-intent");
    expect((await captured(null, "pay_link")).status).toBe(200);
    expect((await reload(orderId)).paymentStatus).toBe("unpaid");
  });

  test("a repeated event is ignored, and works at the /api address too", async () => {
    const { orderId } = await start("sam", "stripe/create-intent");
    const intent = { id: (await reload(orderId)).stripePaymentIntentId };
    expect((await stripeEvent("payment_intent.succeeded", intent, "evt_1", "/api/payments/stripe/webhook")).status).toBe(200);
    await Order.updateOne({ _id: orderId }, { paymentStatus: "unpaid" });
    expect((await stripeEvent("payment_intent.succeeded", intent, "evt_1")).status).toBe(200);
    expect((await reload(orderId)).paymentStatus).toBe("unpaid"); // the second delivery did nothing
  });

  test("a failed payment releases the stock, and a later success still completes the order", async () => {
    const { orderId } = await start("sam", "stripe/create-intent");
    const intent = { id: (await reload(orderId)).stripePaymentIntentId };
    await stripeEvent("payment_intent.payment_failed", intent);
    expect(await stock()).toBe(10);
    await stripeEvent("payment_intent.succeeded", intent);
    expect(await reload(orderId)).toMatchObject({ status: "processing", paymentStatus: "paid" });
    expect(await stock()).toBe(8);
  });

  test("a payment that arrives after the items sold out is refunded", async () => {
    const { orderId } = await start("sam", "stripe/create-intent");
    const intent = { id: (await reload(orderId)).stripePaymentIntentId };
    await releaseExpiredOrders(Date.now() + 31 * 60_000);
    await Product.updateOne({ _id: product._id }, { stock: 1 });
    expect((await stripeEvent("payment_intent.succeeded", intent)).status).toBe(200);
    expect(fakes.stripeRefund).toHaveBeenCalledOnce();
    expect(await reload(orderId)).toMatchObject({ status: "cancelled", paymentStatus: "refunded" });
    expect(await stock()).toBe(1);
  });
});

describe("refunds", () => {
  const paidOrder = async (user = "sam") => {
    const { orderId, rzpOrderId } = await start(user, "razorpay/create-order");
    await captured(rzpOrderId, `pay_${user}`);
    return orderId;
  };

  test("cancelling a paid order refunds it once and restocks it", async () => {
    const id = await paidOrder();
    const replies = await Promise.all([as("sam").patch(`/orders/${id}/cancel`), as("sam").patch(`/orders/${id}/cancel`)]);
    expect(replies.map((r) => r.status).filter((s) => s === 200)).toHaveLength(1);
    expect(fakes.rzpRefund).toHaveBeenCalledOnce();
    expect(await reload(id)).toMatchObject({ status: "cancelled", paymentStatus: "refunded" });
    expect(await stock()).toBe(10);
  });

  test("if the refund fails, the order stays paid", async () => {
    const id = await paidOrder();
    fakes.rzpRefund.mockRejectedValueOnce(new Error("down"));
    expect((await as("sam").patch(`/orders/${id}/cancel`)).status).toBe(502);
    expect(await reload(id)).toMatchObject({ status: "processing", paymentStatus: "paid" });
    expect(await stock()).toBe(8);
  });

  test("a full refund made in the gateway's dashboard closes the order; a partial one doesn't", async () => {
    const id = await paidOrder();
    const amount = (await reload(id)).chargeAmount!;
    const refund = (value: number, refundId: string) => razorpayEvent("refund.processed", { refund: { entity: { id: refundId, payment_id: "pay_sam", amount: value } } });
    await refund(100, "rfnd_1");
    expect((await reload(id)).paymentStatus).toBe("paid");
    await refund(amount, "rfnd_2");
    expect(await reload(id)).toMatchObject({ status: "refunded", paymentStatus: "refunded" });
    expect(await stock()).toBe(10);
  });

  test("a customer can't cancel someone else's order", async () => {
    const id = await paidOrder();
    expect((await as("kim").patch(`/orders/${id}/cancel`)).status).toBe(404);
  });
});
