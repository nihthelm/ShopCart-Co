import type { ClientSession } from "mongoose";
import { inTransaction } from "../config/db.js";
import { logger } from "../config/logger.js";
import { razorpayGateway } from "../gateways/razorpay.js";
import { stripeGateway } from "../gateways/stripe.js";
import { Cart } from "../models/Cart.js";
import { Coupon } from "../models/Coupon.js";
import { Order, type OrderDoc } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/apiError.js";
import { enqueue } from "./outbox.js";
import { quote } from "./pricing.js";

/*
 * Life of an order's stock:
 *   checkout            items leave stock, held for 30 minutes
 *   paid                the hold becomes permanent
 *   failed or expired   items go back
 *   refunded unshipped  items go back
 */
const HOLD_MS = 30 * 60 * 1000;
const ABANDONED_MS = 24 * 60 * 60 * 1000;

class OutOfStock extends AppError {
  constructor(name: string) { super(409, `Insufficient stock for "${name}"`); }
}

/** Takes items out of stock. The check and the change are one update, so two buyers can't both get the last one. */
const takeStock = async (items: OrderDoc["items"] | { productId: unknown; name: string; qty: number }[], session: ClientSession) => {
  for (const item of items) {
    const { modifiedCount } = await Product.updateOne(
      { _id: item.productId, stock: { $gte: item.qty } },
      { $inc: { stock: -item.qty } },
      { session },
    );
    if (!modifiedCount) throw new OutOfStock(item.name);
  }
};

const returnStock = async (order: OrderDoc, session: ClientSession) => {
  for (const item of order.items) {
    await Product.updateOne({ _id: item.productId }, { $inc: { stock: item.qty } }, { session });
  }
  if (order.couponCode) {
    await Coupon.updateOne({ code: order.couponCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
  }
};

/** Counts one use, unless that would pass the coupon's limit. */
const takeCoupon = async (code: string, session: ClientSession) => {
  const { modifiedCount } = await Coupon.updateOne(
    { code, $or: [{ maxUses: null }, { $expr: { $lt: ["$usedCount", "$maxUses"] } }] },
    { $inc: { usedCount: 1 } },
    { session },
  );
  if (!modifiedCount) throw new AppError(409, "Coupon usage limit reached");
};

/** Creates an unpaid order from the user's cart and holds its stock. */
export const createPendingOrder = async (
  username: string,
  input: { couponCode?: string; shippingAddressId?: string },
  paymentMethod: "card" | "razorpay",
) => {
  const user = await User.findOne({ username }).select("addresses");
  const address = user?.addresses.find((a) => a._id.toString() === input.shippingAddressId);
  if (!address) throw new AppError(400, "Please choose a delivery address");

  // Trying again replaces the last attempt, so one shopper can't hold stock twice.
  for (const previous of await Order.find({ user: username, status: "pending", paymentStatus: "unpaid", stockReserved: true })) {
    await releaseOrder(previous);
  }

  return inTransaction(async (session) => {
    const { lines, couponCode, breakdown } = await quote({ username }, input.couponCode, session);
    await takeStock(lines, session);
    if (couponCode) await takeCoupon(couponCode, session);
    const { label, street, city, state, zip, country } = address;
    const [order] = await Order.create(
      [{
        user: username, items: lines, ...breakdown, couponCode, paymentMethod,
        shippingAddress: { label, street, city, state, zip, country },
        stockReserved: true, reservedUntil: new Date(Date.now() + HOLD_MS),
      }],
      { session },
    );
    return order!;
  });
};

/** Cancels an order that was never paid and puts its items back. Does nothing if it has been paid. */
export const releaseOrder = async (order: OrderDoc) => {
  const released = await inTransaction(async (session) => {
    const before = await Order.findOneAndUpdate(
      { _id: order._id, status: "pending", paymentStatus: "unpaid" },
      { $set: { status: "cancelled", stockReserved: false }, $unset: { reservedUntil: 1 } },
      { session, returnDocument: "before" },
    );
    if (before?.stockReserved) await returnStock(before, session);
    return before;
  });
  if (released?.stripePaymentIntentId) {
    // Best effort: stops a late payment. If one still arrives, finalizePaidOrder handles it.
    await stripeGateway.cancelIntent(released.stripePaymentIntentId).catch((err: Error) =>
      logger.info({ orderId: order.id, reason: err.message }, "Stripe intent not cancelled"));
  }
  return Boolean(released);
};

/**
 * Completes an order once its payment is confirmed. The browser and the webhook can both
 * report the same payment; only the first call changes anything.
 */
export const finalizePaidOrder = async (orderId: unknown, transactionId: string) => {
  const paid = { paymentStatus: "paid", status: "processing", transactionId, paidAt: new Date() } as const;
  try {
    await inTransaction(async (session) => {
      const before = await Order.findOneAndUpdate(
        { _id: orderId, paymentStatus: "unpaid" },
        { $set: { ...paid, stockReserved: true }, $unset: { reservedUntil: 1 } },
        { session, returnDocument: "before" },
      );
      if (!before) return;
      if (!before.stockReserved) {
        // The hold ran out before the payment arrived, so take the items again if they're still there.
        await takeStock(before.items, session);
        if (before.couponCode) await Coupon.updateOne({ code: before.couponCode }, { $inc: { usedCount: 1 } }, { session });
      }
      await Cart.deleteOne({ user: before.user }, { session });
      await enqueue(before._id, "paid", session);
    });
  } catch (err) {
    if (!(err instanceof OutOfStock)) throw err;
    logger.warn({ orderId }, "Payment arrived after the items sold out, refunding");
    const order = await Order.findOneAndUpdate({ _id: orderId, paymentStatus: "unpaid" }, { $set: paid }, { returnDocument: "after" });
    if (order) await refundOrder(order, "cancelled");
  }
};

/** Records a completed refund. Items go back to stock unless they have already shipped. */
export const completeRefund = (orderId: unknown) =>
  inTransaction(async (session) => {
    const order = await Order.findOne({ _id: orderId, paymentStatus: { $in: ["paid", "refunding"] } }).session(session);
    if (!order) return;
    if (order.stockReserved && order.status === "processing") await returnStock(order, session);
    order.status = order.refundTo ?? "refunded";
    order.paymentStatus = "refunded";
    order.stockReserved = false;
    order.refundedAt = new Date();
    await order.save({ session });
    await enqueue(order._id, "refunded", session);
  });

/** Returns the customer's money, then closes the order as cancelled or refunded. */
export const refundOrder = async (order: OrderDoc, to: "cancelled" | "refunded") => {
  // Claiming the order first means two clicks can't send two refunds.
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status, paymentStatus: "paid" },
    { $set: { paymentStatus: "refunding", refundTo: to } },
    { returnDocument: "after" },
  );
  if (!claimed) throw new AppError(409, "This order has just changed. Please reload and try again.");

  try {
    // Orders made before online payment have nothing to send back.
    if (claimed.transactionId) await (claimed.paymentMethod === "razorpay" ? razorpayGateway : stripeGateway).refund(claimed);
  } catch (err) {
    logger.error({ err, orderId: order.id }, "Refund failed");
    await Order.updateOne({ _id: order._id, paymentStatus: "refunding" }, { $set: { paymentStatus: "paid" }, $unset: { refundTo: 1 } });
    throw new AppError(502, "The refund could not be made. Please try again.");
  }
  await completeRefund(order._id);
};

/** Releases orders whose hold has run out, and closes old ones that were never paid. */
export const releaseExpiredOrders = async (now = Date.now()) => {
  const expired = await Order.find({
    status: "pending", paymentStatus: "unpaid",
    $or: [{ reservedUntil: { $lt: new Date(now) } }, { createdAt: { $lt: new Date(now - ABANDONED_MS) } }],
  }).limit(100);
  for (const order of expired) await releaseOrder(order);
  return expired.length;
};
