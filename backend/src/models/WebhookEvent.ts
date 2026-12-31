import { model, Schema } from "mongoose";

/** Webhook events already handled, so a repeat delivery is ignored. */
const webhookEventSchema = new Schema({
  _id: { type: String, required: true }, // "stripe:evt_..." or "razorpay:..."
  handledAt: { type: Date, default: Date.now, expires: "30d" },
});

export const WebhookEvent = model("WebhookEvent", webhookEventSchema);
