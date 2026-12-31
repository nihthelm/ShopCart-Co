import { createRequire } from "node:module";
import { createHmac } from "node:crypto";

const require = createRequire(import.meta.url);

export const mongoose = require("mongoose");
export const app = require("../../src/app");
export const Cart = require("../../src/models/Cart");
export const Coupon = require("../../src/models/Coupon");
export const Order = require("../../src/models/Order");
export const Product = require("../../src/models/Product");
export const User = require("../../src/models/User");
const jwt = require("jsonwebtoken");

export const connect = () => mongoose.connect(process.env.MONGODB_URI);
export const disconnect = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};
export const clear = async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
};

export const tokenFor = (username, roles = [2001]) =>
  `Bearer ${jwt.sign({ UserInfo: { username, roles } }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: "5m" })}`;

export const makeProduct = (fields = {}) =>
  Product.create({ name: "Desk lamp", price: 50, stock: 10, createdBy: "admin", ...fields });

export const makeRazorpayOrder = (user, product, rzpOrderId, fields = {}) =>
  Order.create({
    user,
    items: [{ productId: product._id, name: product.name, price: product.price, qty: 2 }],
    subtotal: 100, tax: 8, shipping: 0, totalAmount: 108,
    paymentMethod: "razorpay",
    transactionId: rzpOrderId,
    razorpayOrderId: rzpOrderId,
    ...fields,
  });

const hmac = (secret, text) => createHmac("sha256", secret).update(text).digest("hex");

/** What Razorpay's checkout hands the browser after a genuine payment. */
export const signedPayment = (rzpOrderId, paymentId) => ({
  razorpay_order_id: rzpOrderId,
  razorpay_payment_id: paymentId,
  razorpay_signature: hmac(process.env.RAZORPAY_KEY_SECRET, `${rzpOrderId}|${paymentId}`),
});

export const signedWebhook = (event) => {
  const body = JSON.stringify(event);
  return { body, signature: hmac(process.env.RAZORPAY_WEBHOOK_SECRET, body) };
};
