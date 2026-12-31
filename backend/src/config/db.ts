import mongoose, { type ClientSession } from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

export const connectDB = async () => {
  await mongoose.connect(env.MONGODB_URI);
  logger.info("MongoDB connected");
};

/** Runs `work` in a transaction: every write is kept, or none is. Conflicts are retried. */
export const inTransaction = async <T>(work: (session: ClientSession) => Promise<T>): Promise<T> => {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
};
