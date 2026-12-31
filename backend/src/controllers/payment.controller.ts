import type { RequestHandler } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { razorpayGateway } from "../gateways/razorpay.js";
import { stripeGateway } from "../gateways/stripe.js";
import { Order, type OrderDoc } from "../models/Order.js";
import { couponDiscount } from "../models/Coupon.js";
import { WebhookEvent } from "../models/WebhookEvent.js";
import { completeRefund, createPendingOrder, finalizePaidOrder, releaseOrder } from "../services/orders.js";
import { loadCoupon, quote } from "../services/pricing.js";
import { AppError } from "../utils/apiError.js";
import { razorpayCurrency, toRazorpayCharge } from "../utils/currency.js";
import { objectId, route } from "../utils/route.js";

const couponCode = z.string().trim().min(1).max(40);
const checkout = z.object({ couponCode: couponCode.optional(), shippingAddressId: objectId.optional() });

/** Prices the signed-in user's cart, or the listed items for a guest. */
export const getQuote = route(
  {
    body: z.object({
      couponCode: couponCode.optional(),
      items: z.array(z.object({ productId: objectId, qty: z.number().int().min(1).max(99) })).min(1).max(100).optional(),
    }),
  },
  async (input) => {
    const { items, couponCode: code } = input.body;
    const { lines, breakdown, couponCode: applied } = await quote(items ? { items } : { username: input.user.username }, code);
    return { lines, breakdown, couponCode: applied, razorpay: toRazorpayCharge(breakdown.totalAmount) };
  },
);

export const validateCoupon = route(
  { query: z.object({ code: couponCode, cartTotal: z.coerce.number().min(0).default(0) }) },
  async ({ query }) => {
    const coupon = (await loadCoupon(query.code, query.cartTotal))!;
    return { valid: true, discount: couponDiscount(coupon, query.cartTotal), type: coupon.type, value: coupon.value };
  },
);

const breakdownOf = (order: OrderDoc) =>
  ({ subtotal: order.subtotal, couponDiscount: order.couponDiscount, tax: order.tax, shipping: order.shipping, totalAmount: order.totalAmount });

/** Asks the gateway to take payment. If it can't, the held stock goes back. */
const withGateway = async <T>(order: OrderDoc, start: () => Promise<T>): Promise<T> => {
  try {
    return await start();
  } catch (err) {
    await releaseOrder(order);
    if (err instanceof AppError) throw err;
    throw Object.assign(new AppError(502, "The payment provider could not be reached. Please try again."), { cause: err });
  }
};

/* ── Stripe ── */

export const stripeCreateIntent = route({ body: checkout }, async ({ user, body, req }) => {
  const order = await createPendingOrder(user.username, body, "card");
  return withGateway(order, async () => {
    const intent = await stripeGateway.createIntent(order).catch((err) => { req.log.error({ err }, "Stripe intent failed"); throw err; });
    order.set({ stripePaymentIntentId: intent.id, chargeCurrency: "USD", chargeAmount: intent.amount, exchangeRate: 1 });
    await order.save();
    return { gateway: "stripe", clientSecret: intent.clientSecret, orderId: order.id, breakdown: breakdownOf(order) };
  });
});

/* ── Razorpay ── */

export const razorpayRate = route({}, () => razorpayCurrency());

export const razorpayCreateOrder = route({ body: checkout }, async ({ user, body, req }) => {
  const order = await createPendingOrder(user.username, body, "razorpay");
  return withGateway(order, async () => {
    const created = await razorpayGateway.createOrder(order).catch((err) => { req.log.error({ err }, "Razorpay order failed"); throw err; });
    order.set({ razorpayOrderId: created.id, chargeCurrency: created.currency, chargeAmount: created.amount, exchangeRate: created.rate });
    await order.save();
    return {
      gateway: "razorpay", rzpOrderId: created.id, amount: created.amount, currency: created.currency, rate: created.rate,
      keyId: env.RAZORPAY_KEY_ID, orderId: order.id, breakdown: breakdownOf(order),
    };
  });
});

export const razorpayVerify = route(
  {
    body: z.object({
      orderId: objectId,
      razorpay_order_id: z.string().min(1),
      razorpay_payment_id: z.string().min(1),
      razorpay_signature: z.string().min(1),
    }),
  },
  async ({ user, body }) => {
    if (!razorpayGateway.paymentIsGenuine(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
      throw new AppError(400, "Payment verification failed");
    }
    // The signature only proves the payment is real. It must also be for this order, and this customer's.
    const order = await Order.findOne({ _id: body.orderId, user: user.username });
    if (!order) throw new AppError(404, "Order not found");
    if (order.razorpayOrderId !== body.razorpay_order_id) throw new AppError(400, "This payment is for a different order");
    await finalizePaidOrder(order._id, body.razorpay_payment_id);
    return { success: true, orderId: order.id };
  },
);

/* ── Webhooks ── */

/** Handles each event once. It is recorded only after it succeeds, so a failed one can be sent again. */
const once = async (eventId: string, handle: () => Promise<unknown>) => {
  if (await WebhookEvent.exists({ _id: eventId })) return;
  await handle();
  await WebhookEvent.updateOne({ _id: eventId }, { $setOnInsert: { handledAt: new Date() } }, { upsert: true });
};

const findAnd = async (filter: Record<string, string>, act: (order: OrderDoc) => Promise<unknown>) => {
  const order = await Order.findOne(filter);
  if (order) await act(order);
};

export const stripeWebhook: RequestHandler = async (req, res) => {
  const event = stripeGateway.readEvent(req.rawBody ?? Buffer.alloc(0), req.get("stripe-signature") ?? "");
  await once(`stripe:${event.id}`, async () => {
    switch (event.type) {
      case "payment_intent.succeeded":
        return findAnd({ stripePaymentIntentId: event.data.object.id }, (o) => finalizePaidOrder(o._id, event.data.object.id));
      case "payment_intent.payment_failed":
        return findAnd({ stripePaymentIntentId: event.data.object.id }, releaseOrder);
      case "charge.refunded": {
        const { payment_intent: intent, refunded } = event.data.object;
        // `refunded` is false for a partial refund, which leaves the order as it is
        if (typeof intent === "string" && refunded) return findAnd({ transactionId: intent }, (o) => completeRefund(o._id));
      }
    }
  });
  res.json({ received: true });
};

const razorpayEvent = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: z.object({ id: z.string(), order_id: z.string().nullish() }) }).optional(),
    refund: z.object({ entity: z.object({ id: z.string(), payment_id: z.string(), amount: z.number() }) }).optional(),
  }).default({}),
});

export const razorpayWebhook: RequestHandler = async (req, res) => {
  razorpayGateway.checkWebhook(req.rawBody ?? Buffer.alloc(0), req.get("x-razorpay-signature") ?? "");
  const { event, payload } = razorpayEvent.parse(req.body);
  const payment = payload.payment?.entity;
  const refund = payload.refund?.entity;
  const eventId = req.get("x-razorpay-event-id") ?? `${event}:${refund?.id ?? payment?.id ?? "none"}`;

  await once(`razorpay:${eventId}`, async () => {
    // Payments made outside the shop, such as payment links, have no order ID
    if (event === "payment.captured" && payment?.order_id) {
      return findAnd({ razorpayOrderId: payment.order_id }, (o) => finalizePaidOrder(o._id, payment.id));
    }
    if (event === "payment.failed" && payment?.order_id) return findAnd({ razorpayOrderId: payment.order_id }, releaseOrder);
    if (event === "refund.processed" && refund) {
      return findAnd({ transactionId: refund.payment_id }, async (o) => {
        if (o.chargeAmount == null || refund.amount >= o.chargeAmount) await completeRefund(o._id);
      });
    }
    if (event === "refund.failed" && refund) req.log.error({ paymentId: refund.payment_id }, "Razorpay could not complete a refund");
  });
  res.json({ received: true });
};
