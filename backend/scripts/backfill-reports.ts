import "dotenv/config";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { Order } from "../src/models/Order.js";
import { reports } from "../src/services/reports.js";

/* Copies every paid or refunded order to PostgreSQL, for orders placed before reports existed. Only reads from MongoDB. */

await mongoose.connect(env.MONGODB_URI, { autoIndex: false });
let count = 0;
for await (const order of Order.find({ paymentStatus: { $in: ["paid", "refunding", "refunded"] } }).cursor()) {
  await reports.copyOrder(order);
  count++;
}
console.log(`Copied ${count} orders`);
await reports.close();
await mongoose.disconnect();
