import { afterEach, expect, test } from "vitest";
import { env } from "../src/config/env.js";
import { toRazorpayCharge } from "../src/utils/currency.js";

const original = { ...env };
afterEach(() => { Object.assign(env, original); });

test("a USD total is converted to paise at the configured rate", () => {
  expect(toRazorpayCharge(50)).toEqual({ currency: "INR", rate: 90, amount: 450_000 }); // ₹4,500, not ₹50
});

test("a USD Razorpay account is charged in cents", () => {
  env.RAZORPAY_CURRENCY = "USD";
  expect(toRazorpayCharge(50.55)).toEqual({ currency: "USD", rate: 1, amount: 5055 });
});
