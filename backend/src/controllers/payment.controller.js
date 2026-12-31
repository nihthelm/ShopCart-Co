const Order = require("../models/Order");
const Cart = require("../models/Cart");
const Product = require("../models/Product");
const Coupon = require("../models/Coupon");
const User = require("../models/User");
const crypto = require("crypto");
const { razorpayCurrency, toCharge } = require("../utils/currency");

const TAX_RATE = 0.08;
const SHIPPING_FLAT = 5.99;

/* ─────────────────────────────────────────────────
   SHARED: compute cart totals + build order payload
───────────────────────────────────────────────── */
const buildOrderPayload = async (req) => {
  const { couponCode, shippingAddressId } = req.body;

  const cart = await Cart.findOne({ user: req.user })
    .populate("items.productId")
    .exec();

  if (!cart || cart.items.length === 0)
    throw Object.assign(new Error("Cart is empty"), { status: 400 });

  for (const item of cart.items) {
    if (!item.productId || item.productId.isDeleted)
      throw Object.assign(new Error("A product in your cart is no longer available"), { status: 400 });
    if (item.productId.stock < item.qty)
      throw Object.assign(new Error(`Insufficient stock for "${item.productId.name}"`), { status: 400 });
  }

  const subtotal = cart.items.reduce((s, i) => s + i.qty * i.productId.price, 0);

  let couponDiscount = 0, couponCodeApplied = null;
  if (couponCode) {
    const coupon = await Coupon.findOne({ code: couponCode.toUpperCase() });
    if (coupon) {
      const v = coupon.isValid(subtotal);
      if (!v.valid) throw Object.assign(new Error(v.reason), { status: 400 });
      couponDiscount = coupon.calcDiscount(subtotal);
      couponCodeApplied = coupon.code;
    }
  }

  const discounted = subtotal - couponDiscount;
  const tax      = Math.round(discounted * TAX_RATE * 100) / 100;
  const shipping = discounted >= 75 ? 0 : SHIPPING_FLAT;
  const totalAmount = Math.round((discounted + tax + shipping) * 100) / 100;

  let shippingAddress = null;
  if (shippingAddressId) {
    const userDoc = await User.findOne({ username: req.user });
    shippingAddress = userDoc?.addresses?.id(shippingAddressId) || null;
  }

  const orderItems = cart.items.map((item) => ({
    productId: item.productId._id,
    name:  item.productId.name,
    price: item.productId.price,
    qty:   item.qty,
    image: item.productId.images?.[0] || null,
  }));

  return {
    orderItems, subtotal, couponDiscount, couponCodeApplied,
    tax, shipping, totalAmount, shippingAddress,
    cart,
  };
};

/* ─────────────────────────────────────────────────
   SHARED: complete an order once its payment is confirmed.
   The browser and the webhook can both report the same payment.
   Only the call that flips "unpaid" to "paid" goes on to change
   coupon use, stock and the cart, so they change exactly once.
───────────────────────────────────────────────── */
const completePaidOrder = async (orderId, transactionId) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: "unpaid" },
    { $set: { paymentStatus: "paid", status: "processing", transactionId } },
    { new: true }
  );
  if (!order) return;

  if (order.couponCode)
    await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
  for (const item of order.items)
    await Product.updateOne({ _id: item.productId }, { $inc: { stock: -item.qty } });
  await Cart.deleteOne({ user: order.user });
};

const signatureMatches = (secret, content, signature) => {
  if (typeof signature !== "string") return false;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(content).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

/* ─────────────────────────────────────────────────
   POST /payments/validate-coupon
───────────────────────────────────────────────── */
const validateCoupon = async (req, res) => {
  const { code, cartTotal } = req.query;
  if (!code) return res.status(400).json({ message: "Code required" });

  const coupon = await Coupon.findOne({ code: code.toUpperCase() });
  if (!coupon) return res.status(404).json({ message: "Coupon not found" });

  const validity = coupon.isValid(Number(cartTotal) || 0);
  if (!validity.valid) return res.status(400).json({ message: validity.reason });

  const discount = coupon.calcDiscount(Number(cartTotal) || 0);
  res.json({ valid: true, discount, type: coupon.type, value: coupon.value });
};

/* ═══════════════════════════════════════════════
   STRIPE
═══════════════════════════════════════════════ */

// POST /payments/stripe/create-intent
const stripeCreateIntent = async (req, res) => {
  const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

  try {
    const payload = await buildOrderPayload(req);
    const { orderItems, subtotal, couponDiscount, couponCodeApplied,
      tax, shipping, totalAmount, shippingAddress } = payload;

    const order = await Order.create({
      user: req.user, items: orderItems,
      subtotal, tax, shipping, couponDiscount, couponCode: couponCodeApplied,
      totalAmount, shippingAddress, status: "pending", paymentStatus: "unpaid",
    });

    const intent = await stripe.paymentIntents.create({
      amount: Math.round(totalAmount * 100),   // cents
      currency: "usd",
      metadata: { orderId: order._id.toString(), username: req.user },
      automatic_payment_methods: { enabled: true },
    });

    order.stripePaymentIntentId = intent.id;
    await order.save();

    res.json({
      gateway: "stripe",
      clientSecret: intent.client_secret,
      orderId: order._id,
      breakdown: { subtotal, couponDiscount, tax, shipping, totalAmount },
    });
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message });
  }
};

// POST /payments/stripe/webhook  (raw body — set in app.js)
const stripeWebhook = async (req, res) => {
  const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers["stripe-signature"];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).json({ message: `Webhook Error: ${err.message}` });
  }

  switch (event.type) {
    case "payment_intent.succeeded": {
      const intent = event.data.object;
      const order = await Order.findOne({ stripePaymentIntentId: intent.id });
      if (order) await completePaidOrder(order._id, intent.id);
      break;
    }
    case "payment_intent.payment_failed": {
      const intent = event.data.object;
      const order = await Order.findOne({ stripePaymentIntentId: intent.id });
      if (order && order.paymentStatus === "unpaid") { order.status = "cancelled"; await order.save(); }
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object;
      const order = await Order.findOne({ transactionId: charge.payment_intent });
      if (order) { order.paymentStatus = "refunded"; order.status = "refunded"; await order.save(); }
      break;
    }
  }

  res.json({ received: true });
};

/* ═══════════════════════════════════════════════
   RAZORPAY
═══════════════════════════════════════════════ */

// GET /payments/razorpay/rate — lets checkout show the converted price before paying
const razorpayRate = (_req, res) => res.json(razorpayCurrency());

// POST /payments/razorpay/create-order
const razorpayCreateOrder = async (req, res) => {
  const Razorpay = require("razorpay");
  const instance = new Razorpay({
    key_id:     process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

  try {
    const payload = await buildOrderPayload(req);
    const { orderItems, subtotal, couponDiscount, couponCodeApplied,
      tax, shipping, totalAmount, shippingAddress } = payload;

    // Create pending order first
    const order = await Order.create({
      user: req.user, items: orderItems,
      subtotal, tax, shipping, couponDiscount, couponCode: couponCodeApplied,
      totalAmount, shippingAddress, status: "pending", paymentStatus: "unpaid",
      paymentMethod: "razorpay",
    });

    // Prices are in USD; Razorpay charges in its own currency, usually INR
    const charge = toCharge(totalAmount);

    const rzpOrder = await instance.orders.create({
      amount:   charge.amount,
      currency: charge.currency,
      receipt:  order._id.toString(),
      notes:    { orderId: order._id.toString(), username: req.user },
    });

    // Store Razorpay order id for verification
    order.razorpayOrderId = rzpOrder.id;
    order.chargeCurrency  = charge.currency;
    order.chargeAmount    = charge.amount;
    order.exchangeRate    = charge.rate;
    await order.save();

    res.json({
      gateway:       "razorpay",
      rzpOrderId:    rzpOrder.id,
      amount:        rzpOrder.amount,
      currency:      rzpOrder.currency,
      rate:          charge.rate,
      keyId:         process.env.RAZORPAY_KEY_ID,
      orderId:       order._id,
      breakdown:     { subtotal, couponDiscount, tax, shipping, totalAmount },
    });
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message });
  }
};

// POST /payments/razorpay/verify
// Called by frontend after successful Razorpay payment
const razorpayVerify = async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    orderId,           // our internal order _id
  } = req.body;

  // 1. The signature proves Razorpay took this payment for this Razorpay order
  if (!signatureMatches(
    process.env.RAZORPAY_KEY_SECRET,
    `${razorpay_order_id}|${razorpay_payment_id}`,
    razorpay_signature
  )) {
    return res.status(400).json({ message: "Payment verification failed: signature mismatch" });
  }

  // 2. The order must belong to this customer...
  const order = await Order.findOne({ _id: String(orderId), user: req.user });
  if (!order) return res.status(404).json({ message: "Order not found" });

  // 3. ...and be the one this payment was made for.
  //    Orders from before razorpayOrderId existed kept it in transactionId.
  if ((order.razorpayOrderId ?? order.transactionId) !== razorpay_order_id) {
    return res.status(400).json({ message: "This payment is for a different order" });
  }

  await completePaidOrder(order._id, razorpay_payment_id);

  res.json({ success: true, orderId: order._id });
};

// POST /payments/razorpay/webhook  (Razorpay async events)
const razorpayWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[razorpay] RAZORPAY_WEBHOOK_SECRET is not set, refusing webhook");
    return res.status(503).json({ message: "Webhook not configured" });
  }

  // req.body is the raw request, so the signature covers exactly what Razorpay sent
  if (!Buffer.isBuffer(req.body) || !signatureMatches(secret, req.body, req.headers["x-razorpay-signature"])) {
    return res.status(400).json({ message: "Webhook signature mismatch" });
  }

  const event = JSON.parse(req.body.toString("utf8"));
  // Payments made outside the shop, such as payment links, have no order ID
  const findOrder = async (rzpOrderId) =>
    rzpOrderId && Order.findOne({ $or: [{ razorpayOrderId: rzpOrderId }, { transactionId: rzpOrderId }] });

  switch (event.event) {
    case "payment.captured": {
      const payment = event.payload.payment.entity;
      const order = await findOrder(payment.order_id);
      if (order) await completePaidOrder(order._id, payment.id);
      break;
    }
    case "payment.failed": {
      const payment = event.payload.payment.entity;
      const order = await findOrder(payment.order_id);
      if (order && order.paymentStatus === "unpaid") { order.status = "cancelled"; await order.save(); }
      break;
    }
    case "refund.created": {
      const refund = event.payload.refund.entity;
      const order  = await Order.findOne({ transactionId: refund.payment_id });
      if (order) { order.paymentStatus = "refunded"; order.status = "refunded"; await order.save(); }
      break;
    }
  }

  res.json({ received: true });
};

module.exports = {
  validateCoupon,
  stripeCreateIntent, stripeWebhook,
  razorpayRate, razorpayCreateOrder, razorpayVerify, razorpayWebhook,
};
