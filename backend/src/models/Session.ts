import { model, Schema } from "mongoose";

/** One signed-in device. Only hashes of its refresh token are stored. */
const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true },
    previousHash: String,
    rotatedAt: { type: Date, default: Date.now },
    userAgent: String,
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model("Session", sessionSchema);
