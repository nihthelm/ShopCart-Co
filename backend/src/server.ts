import "dotenv/config"; // must stay first: it loads .env before anything reads it
import { createServer } from "node:http";
import mongoose from "mongoose";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { releaseExpiredOrders } from "./services/orders.js";

const server = createServer(app);

try {
  await connectDB();
} catch (err) {
  logger.fatal({ err }, "Could not connect to MongoDB");
  process.exit(1);
}
server.listen(env.PORT, () => logger.info(`Server running on port ${env.PORT}`));

const sweep = setInterval(() => {
  releaseExpiredOrders()
    .then((count) => count && logger.info({ count }, "Released expired orders"))
    .catch((err: unknown) => logger.error({ err }, "Releasing expired orders failed"));
}, 60_000);

/** Lets requests in progress finish before a deploy replaces this process. */
const shutdown = () => {
  clearInterval(sweep);
  server.close(() => { void mongoose.disconnect().finally(() => process.exit(0)); });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
