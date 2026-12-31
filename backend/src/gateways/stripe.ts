import Stripe from "stripe";
import { env } from "../config/env.js";
import type { OrderDoc } from "../models/Order.js";
import { AppError } from "../utils/apiError.js";

let client: Stripe | undefined;
const stripe = () => {
  if (!env.STRIPE_SECRET_KEY) throw new AppError(503, "Card payments are not set up");
  return (client ??= new Stripe(env.STRIPE_SECRET_KEY));
};

export const stripeGateway = {
  async createIntent(order: OrderDoc) {
    const amount = Math.round(order.totalAmount * 100);
    const intent = await stripe().paymentIntents.create(
      {
        amount, currency: "usd",
        metadata: { orderId: order.id, username: order.user },
        automatic_payment_methods: { enabled: true },
      },
      { idempotencyKey: `intent_${order.id}` },
    );
    return { id: intent.id, clientSecret: intent.client_secret, amount };
  },

  async cancelIntent(intentId: string) {
    await stripe().paymentIntents.cancel(intentId);
  },

  async refund(order: OrderDoc) {
    await stripe().refunds.create({ payment_intent: order.transactionId! }, { idempotencyKey: `refund_${order.id}` });
  },

  readEvent(rawBody: Buffer, signature: string) {
    if (!env.STRIPE_WEBHOOK_SECRET) throw new AppError(503, "Webhook not configured");
    try {
      return stripe().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
    } catch {
      throw new AppError(400, "Webhook signature mismatch");
    }
  },
};
