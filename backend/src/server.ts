import "dotenv/config"; // must stay first: it loads .env before anything reads it
import { createServer } from "node:http";
import mongoose from "mongoose";
import { app } from "./app.js";
import { alerts } from "./config/alerts.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { releaseExpiredOrders } from "./services/orders.js";
import { runOutbox } from "./services/outbox.js";
import { reports } from "./services/reports.js";

const server = createServer(app);

try {
  await connectDB();
} catch (err) {
  logger.fatal({ err }, "Could not connect to MongoDB");
  alerts.send(err, { job: "startup" });
  await alerts.flush();
  process.exit(1);
}
server.listen(env.PORT, () => logger.info(`Server running on port ${env.PORT}`));

const failed = (message: string) => (err: unknown) => {
  logger.error({ err }, message);
  alerts.send(err, { job: message });
};

const sweep = setInterval(() => {
  releaseExpiredOrders()
    .then((count) => count && logger.info({ count }, "Released expired orders"))
    .catch(failed("Releasing expired orders failed"));
}, 60_000);

/** Reports, invoices and emails for orders that have changed. */
let working: Promise<unknown> | undefined;
const outbox = setInterval(() => {
  working ??= runOutbox()
    .catch(failed("Working through the outbox failed"))
    .finally(() => { working = undefined; });
}, 5_000);

/** Lets requests in progress finish before a deploy replaces this process. */
const shutdown = () => {
  clearInterval(sweep);
  clearInterval(outbox);
  server.close(() => {
    void Promise.resolve(working).then(() => Promise.allSettled([reports.close(), mongoose.disconnect(), alerts.flush()])).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
