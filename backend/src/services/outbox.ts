import type { ClientSession } from "mongoose";
import { logger } from "../config/logger.js";
import { Order, type OrderDoc } from "../models/Order.js";
import { OutboxJob, type JobName } from "../models/OutboxJob.js";
import { User } from "../models/User.js";
import { invoices } from "./invoices.js";
import { mailer } from "./mail.js";
import { reports } from "./reports.js";

/*
 * Checkout never waits for PostgreSQL, S3 or email. It saves jobs here, and this worker
 * does them afterwards. A failed job is tried again later, so every job must be safe to
 * run twice. (An email can arrive twice if the process stops right after sending it.)
 */
const LEASE_MS = 2 * 60 * 1000;
const RETRY_MS = 30 * 1000;
const MAX_RETRY_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 24;
const EMAIL_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const JOBS_FOR: Record<"paid" | "refunded", JobName[]> = {
  paid: ["report", "invoice", "email"],
  refunded: ["report"],
};

/** Records the work an order change needs. Pass the session of the transaction that made the change. */
export const enqueue = (orderId: unknown, event: "paid" | "refunded", session: ClientSession) =>
  OutboxJob.insertMany(JOBS_FOR[event].map((job) => ({ orderId, event, job })), { session });

const handlers: Record<JobName, { ready: () => boolean; run: (order: OrderDoc) => Promise<unknown> }> = {
  report: { ready: () => reports.enabled, run: (order) => reports.copyOrder(order) },
  invoice: {
    ready: () => invoices.enabled,
    run: async (order) => {
      const invoiceKey = await invoices.save(order);
      await Order.updateOne({ _id: order._id }, { $set: { invoiceKey } });
    },
  },
  email: {
    ready: () => mailer.enabled,
    run: async (order) => {
      // A confirmation is no use once the order is refunded or a day old
      if (order.paymentStatus !== "paid" || Date.now() - (order.paidAt ?? order.createdAt).getTime() > EMAIL_MAX_AGE_MS) return;
      const user = await User.findOne({ username: order.user }).select("email");
      if (user?.email) await mailer.sendOrderConfirmation(user.email, order);
    },
  },
};

/** Does up to `limit` waiting jobs. Jobs for a service that isn't set up stay in the queue until it is. */
export const runOutbox = async (limit = 50) => {
  const job = { $in: (Object.keys(handlers) as JobName[]).filter((name) => handlers[name].ready()) };
  let done = 0;
  for (let i = 0; i < limit; i++) {
    const now = Date.now();
    const next = await OutboxJob.findOneAndUpdate(
      { doneAt: null, failedAt: null, runAt: { $lte: new Date(now) }, job },
      { $set: { runAt: new Date(now + LEASE_MS) }, $inc: { attempts: 1 } },
      { sort: { runAt: 1 }, returnDocument: "after" },
    );
    if (!next) break;
    try {
      const order = await Order.findById(next.orderId);
      if (order) await handlers[next.job].run(order);
      await OutboxJob.updateOne({ _id: next._id }, { $set: { doneAt: new Date() }, $unset: { lastError: 1 } });
      done++;
    } catch (err) {
      const givingUp = next.attempts >= MAX_ATTEMPTS;
      logger[givingUp ? "error" : "warn"]({ err, job: next.job, orderId: next.orderId, attempts: next.attempts }, givingUp ? "Job failed for good" : "Job failed, will retry");
      const wait = Math.min(RETRY_MS * 2 ** (next.attempts - 1), MAX_RETRY_MS);
      await OutboxJob.updateOne({ _id: next._id }, {
        $set: { runAt: new Date(Date.now() + wait), lastError: String(err instanceof Error ? err.message : err).slice(0, 300), ...(givingUp && { failedAt: new Date() }) },
      });
    }
  }
  return done;
};
