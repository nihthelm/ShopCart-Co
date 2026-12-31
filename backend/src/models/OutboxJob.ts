import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const JOBS = ["report", "invoice", "email"] as const;
export type JobName = (typeof JOBS)[number];

const DAY_S = 24 * 60 * 60;

/** Work to do after an order changes. Saved in the same transaction as the change, so neither exists without the other. */
const outboxJobSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, required: true },
    event: { type: String, enum: ["paid", "refunded"], required: true },
    job: { type: String, enum: JOBS, required: true },
    attempts: { type: Number, default: 0 },
    /** When the job may next be tried. Taking a job moves this forward, so another worker leaves it alone. */
    runAt: { type: Date, default: Date.now },
    doneAt: Date,
    failedAt: Date,
    lastError: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
outboxJobSchema.index({ orderId: 1, event: 1, job: 1 }, { unique: true });
outboxJobSchema.index({ doneAt: 1, runAt: 1 });
outboxJobSchema.index({ doneAt: 1 }, { name: "remove_finished", expireAfterSeconds: 30 * DAY_S });

export type OutboxJobDoc = HydratedDocument<InferSchemaType<typeof outboxJobSchema>>;
export const OutboxJob = model("OutboxJob", outboxJobSchema);
