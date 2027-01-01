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
  /** How many proxies sit in front of the API: 3 on Render, as `/health` reports. Client IPs for rate limits depend on it. */
  TRUST_PROXY: z.preprocess((v) => v || undefined, z.coerce.number().int().min(0).default(process.env.RENDER ? 3 : 1)),
  /** A long random value that Render's static site puts in front of /api when it forwards requests. */
  SITE_KEY: z.preprocess((v) => v || undefined, z.string().regex(/^[\w-]{24,}$/, "Use at least 24 letters, numbers, dashes or underscores").optional()),
  LOG_LEVEL: optional,
  /** Sends unexpected errors to Sentry. */
  SENTRY_DSN: z.preprocess((v) => v || undefined, z.url().optional()),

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

  /** Sends email over HTTPS instead of SMTP. EMAIL_FROM must be a sender confirmed with Brevo. */
  BREVO_API_KEY: optional,
  EMAIL_FROM: optional,

  /** PostgreSQL for the sales reports. The shop runs without it. */
  DATABASE_URL: optional,

  /** Private S3 bucket for invoices. The shop runs without it. */
  S3_BUCKET: optional,
  AWS_REGION: z.preprocess((v) => v || undefined, z.string().default("us-east-1")),
  AWS_ACCESS_KEY_ID: optional,
  AWS_SECRET_ACCESS_KEY: optional,
  /** Only for a local stand-in for S3. */
  S3_ENDPOINT: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names the settings at fault without printing their values.
  throw new Error(`Invalid environment settings:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
