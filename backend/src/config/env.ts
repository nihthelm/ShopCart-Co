import { z } from "zod";

const text = z.string().trim().min(1);
/** An empty value in .env counts as not set. */
const optional = z.preprocess((v) => (v === "" ? undefined : v), text.optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(3500),
  MONGODB_URI: text,
  ACCESS_TOKEN_SECRET: text,
  REFRESH_TOKEN_SECRET: text,
  FRONTEND_URL: z.preprocess((v) => v || undefined, z.url().default("http://localhost:5173").transform((url) => url.replace(/\/+$/, ""))),
  /** How many proxies sit in front of the API. Client IPs for rate limits depend on it. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  LOG_LEVEL: optional,

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,
  RAZORPAY_CURRENCY: z.preprocess((v) => v || undefined, z.enum(["INR", "USD"]).default("INR")),
  USD_INR_RATE: z.preprocess((v) => v || undefined, z.coerce.number().positive().default(92.5)),

  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,

  SMTP_HOST: z.preprocess((v) => v || undefined, z.string().default("smtp.gmail.com")),
  SMTP_PORT: z.preprocess((v) => v || undefined, z.coerce.number().int().default(587)),
  SMTP_USER: optional,
  SMTP_PASS: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names the settings at fault without printing their values.
  throw new Error(`Invalid environment settings:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
