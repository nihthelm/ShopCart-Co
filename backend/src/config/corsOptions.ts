import type { CorsOptions } from "cors";
import { env } from "./env.js";
import { AppError } from "../utils/apiError.js";

const allowedOrigins = new Set([
  env.FRONTEND_URL,
  "https://shopcart-co.onrender.com",
  ...(env.NODE_ENV === "production" ? [] : ["http://localhost:5173"]),
]);

export const corsOptions: CorsOptions = {
  // Requests without an origin, such as webhooks and health checks, aren't from a browser page.
  origin: (origin, done) =>
    !origin || allowedOrigins.has(origin) ? done(null, true) : done(new AppError(403, "Origin not allowed")),
  credentials: true,
  exposedHeaders: ["X-Request-Id"],
};
