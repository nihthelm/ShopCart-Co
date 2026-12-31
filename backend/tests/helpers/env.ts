import { inject } from "vitest";
import { randomUUID } from "node:crypto";

const uri = new URL(inject("mongoUri"));

// Tests create and delete data, so they must never reach a real database.
if (!["127.0.0.1", "localhost"].includes(uri.hostname)) {
  throw new Error(`Tests may only use a local database, got ${uri.hostname}`);
}
uri.pathname = `/test_${randomUUID().slice(0, 8)}`;

// Every secret is fake and set here, so nothing falls back to backend/.env.
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGODB_URI: uri.toString(),
  ACCESS_TOKEN_SECRET: "test-access-secret",
  REFRESH_TOKEN_SECRET: "test-refresh-secret",
  STRIPE_SECRET_KEY: "sk_test_fake",
  STRIPE_WEBHOOK_SECRET: "whsec_test_fake",
  RAZORPAY_KEY_ID: "rzp_test_fake",
  RAZORPAY_KEY_SECRET: "test-razorpay-secret",
  RAZORPAY_WEBHOOK_SECRET: "test-razorpay-webhook-secret",
  RAZORPAY_CURRENCY: "INR",
  USD_INR_RATE: "90",
  CLOUDINARY_CLOUD_NAME: "fake",
  CLOUDINARY_API_KEY: "fake",
  CLOUDINARY_API_SECRET: "fake",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1",
  SMTP_USER: "fake",
  SMTP_PASS: "fake",
  FRONTEND_URL: "http://localhost:5173",
  BREVO_API_KEY: "",
  EMAIL_FROM: "",
  DATABASE_URL: "",
  S3_BUCKET: "",
  S3_ENDPOINT: "",
  AWS_ACCESS_KEY_ID: "",
  AWS_SECRET_ACCESS_KEY: "",
});
