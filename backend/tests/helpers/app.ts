import { createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import Stripe from "stripe";
import { vi } from "vitest";
import { app } from "../../src/app.js";
import { razorpayGateway } from "../../src/gateways/razorpay.js";
import { stripeGateway } from "../../src/gateways/stripe.js";
import { Cart } from "../../src/models/Cart.js";
import { Coupon } from "../../src/models/Coupon.js";
import { Order } from "../../src/models/Order.js";
import { OutboxJob } from "../../src/models/OutboxJob.js";
import { Product } from "../../src/models/Product.js";
import { Session } from "../../src/models/Session.js";
import { User } from "../../src/models/User.js";
import { WebhookEvent } from "../../src/models/WebhookEvent.js";

export const ADMIN = [2001, 5150];

export const connect = async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  // Unique rules must exist before tests rely on them
  await Promise.all([Cart, Coupon, Order, OutboxJob, Product, Session, User, WebhookEvent].map((m) => m.init()));
};
export const disconnect = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};
export const clear = () => Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));

/** Sends requests as a signed-in user. */
export const as = (username: string, roles = [2001]) => {
  const token = jwt.sign({ UserInfo: { username, roles } }, process.env.ACCESS_TOKEN_SECRET!, { expiresIn: "5m" });
  const send = (method: "get" | "post" | "put" | "patch" | "delete") => (url: string, body?: object) =>
    request(app)[method](url).set("Authorization", `Bearer ${token}`).send(body);
  return { get: send("get"), post: send("post"), put: send("put"), patch: send("patch"), delete: send("delete") };
};

export const makeProduct = (fields = {}) =>
  Product.create({ name: "Desk lamp", price: 50, stock: 10, createdBy: "admin", ...fields });

/** A customer with a delivery address and `qty` of the product in their cart. */
export const makeShopper = async (username: string, productId: unknown, qty = 2) => {
  const user = await User.create({
    username, password: "x", email: `${username}@example.com`, roles: { User: 2001 },
    addresses: [{ street: "1 High St", city: "Pune", state: "MH", zip: "411001", isDefault: true }],
  });
  await Cart.create({ user: username, items: [{ productId, qty }] });
  return { shippingAddressId: user.addresses[0]!._id.toString() };
};

/** Stands in for the payment providers. Everything else in the app is real. */
export const fakeGateways = () => {
  const id = () => randomBytes(6).toString("hex");
  return {
    intent: vi.spyOn(stripeGateway, "createIntent").mockImplementation(async (o) => ({ id: `pi_${id()}`, clientSecret: "secret", amount: o.totalAmount * 100 })),
    cancelIntent: vi.spyOn(stripeGateway, "cancelIntent").mockResolvedValue(undefined),
    stripeRefund: vi.spyOn(stripeGateway, "refund").mockResolvedValue(undefined),
    rzpOrder: vi.spyOn(razorpayGateway, "createOrder").mockImplementation(async (o) => ({ id: `order_${id()}`, amount: o.totalAmount * 9000, currency: "INR", rate: 90 })),
    rzpRefund: vi.spyOn(razorpayGateway, "refund").mockResolvedValue(undefined),
  };
};

const hmac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");

/** What Razorpay's checkout hands the browser after a genuine payment. */
export const signedPayment = (rzpOrderId: string, paymentId: string) => ({
  razorpay_order_id: rzpOrderId,
  razorpay_payment_id: paymentId,
  razorpay_signature: hmac(process.env.RAZORPAY_KEY_SECRET!, `${rzpOrderId}|${paymentId}`),
});

export const razorpayEvent = (event: string, entities: object, options: { id?: string; body?: string; signature?: string } = {}) => {
  const body = options.body ?? JSON.stringify({ event, payload: entities });
  return request(app).post("/payments/razorpay/webhook")
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", options.signature ?? hmac(process.env.RAZORPAY_WEBHOOK_SECRET!, body))
    .set(options.id ? { "x-razorpay-event-id": options.id } : {})
    .send(body);
};
export const captured = (rzpOrderId: string | null, paymentId: string, options = {}) =>
  razorpayEvent("payment.captured", { payment: { entity: { id: paymentId, order_id: rzpOrderId } } }, options);

export const stripeEvent = (type: string, object: object, id = `evt_${randomBytes(6).toString("hex")}`, path = "/payments/stripe/webhook") => {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET! });
  return request(app).post(path).set("Content-Type", "application/json").set("stripe-signature", signature).send(payload);
};

export { app, Cart, Coupon, mongoose, Order, OutboxJob, Product, request, Session, User };
