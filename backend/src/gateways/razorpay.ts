import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { env } from "../config/env.js";
import type { OrderDoc } from "../models/Order.js";
import { AppError } from "../utils/apiError.js";
import { toRazorpayCharge } from "../utils/currency.js";

let client: Razorpay | undefined;
const razorpay = () => {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw new AppError(503, "Razorpay is not set up");
  return (client ??= new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET }));
};

const signatureMatches = (secret: string, content: string | Buffer, signature: string) => {
  const expected = Buffer.from(createHmac("sha256", secret).update(content).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
};

export const razorpayGateway = {
  async createOrder(order: OrderDoc) {
    const charge = toRazorpayCharge(order.totalAmount);
    const created = await razorpay().orders.create({
      amount: charge.amount,
      currency: charge.currency,
      receipt: order.id,
      notes: { orderId: order.id, username: order.user },
    });
    return { id: created.id, ...charge };
  },

  async refund(order: OrderDoc) {
    await razorpay().payments.refund(order.transactionId!, { notes: { orderId: order.id } });
  },

  /** True if Razorpay signed this payment for this Razorpay order. */
  paymentIsGenuine(rzpOrderId: string, paymentId: string, signature: string) {
    if (!env.RAZORPAY_KEY_SECRET) throw new AppError(503, "Razorpay is not set up");
    return signatureMatches(env.RAZORPAY_KEY_SECRET, `${rzpOrderId}|${paymentId}`, signature);
  },

  checkWebhook(rawBody: Buffer, signature: string) {
    if (!env.RAZORPAY_WEBHOOK_SECRET) throw new AppError(503, "Webhook not configured");
    if (!signatureMatches(env.RAZORPAY_WEBHOOK_SECRET, rawBody, signature)) {
      throw new AppError(400, "Webhook signature mismatch");
    }
  },
};
