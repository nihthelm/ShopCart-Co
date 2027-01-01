import cookieParser from "cookie-parser";
import cors from "cors";
import express, { Router } from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { corsOptions } from "./config/corsOptions.js";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { fromSite } from "./middleware/fromSite.js";
import { requestLogger } from "./middleware/logger.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { authRoutes } from "./routes/auth.routes.js";
import { cartRoutes } from "./routes/cart.routes.js";
import { orderRoutes } from "./routes/order.routes.js";
import { checkoutRoutes, paymentRoutes } from "./routes/payment.routes.js";
import { productRoutes } from "./routes/product.routes.js";
import { userRoutes } from "./routes/user.routes.js";
import { AppError } from "./utils/apiError.js";

export const app = express();
app.set("trust proxy", env.TRUST_PROXY);

app.use(fromSite);
app.use(requestLogger);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: "100kb", verify: (req: express.Request, _res, buffer) => { req.rawBody = buffer; } }));
app.use(cookieParser());

const api = Router();
// Request limits are right when `visitor` is your own address. If it isn't, set TRUST_PROXY to `proxies`.
api.get("/health", (req, res) => {
  res.json({
    status: "ok", ts: new Date().toISOString(), version: process.env.RENDER_GIT_COMMIT?.slice(0, 7),
    proxies: req.get("x-forwarded-for")?.split(",").length ?? 0, visitor: req.ip,
  });
});
api.get("/health/ready", async (_req, res) => {
  const database = await mongoose.connection.db?.command({ ping: 1 }, { timeoutMS: 2000 }).then(() => "up", () => "down") ?? "down";
  res.status(database === "up" ? 200 : 503).json({ status: database === "up" ? "ready" : "not ready", database });
});
api.use("/auth", authRoutes);
api.use("/products", productRoutes);
api.use("/cart", cartRoutes);
api.use("/checkout", checkoutRoutes);
api.use("/payments", paymentRoutes);
api.use("/orders", orderRoutes);
api.use("/users", userRoutes);
api.use("/admin", adminRoutes);

app.use("/api", api);
app.use(api); // the older addresses without /api

app.use(() => { throw new AppError(404, "Route not found"); });
app.use(errorHandler);
