import { createRequire } from "node:module";
import { afterEach, expect, test } from "vitest";

const { toCharge } = createRequire(import.meta.url)("../src/utils/currency");
const original = { ...process.env };
afterEach(() => { process.env = { ...original }; });

test("a USD total is converted to paise at the configured rate", () => {
  process.env.USD_INR_RATE = "90";
  expect(toCharge(50)).toEqual({ currency: "INR", rate: 90, amount: 450_000 }); // ₹4,500, not ₹50
});

test("a USD Razorpay account is charged in cents", () => {
  process.env.RAZORPAY_CURRENCY = "USD";
  expect(toCharge(50.55)).toEqual({ currency: "USD", rate: 1, amount: 5055 });
});

test("a bad rate or unknown currency is refused instead of charging the wrong amount", () => {
  process.env.USD_INR_RATE = "free";
  expect(() => toCharge(50)).toThrow(/USD_INR_RATE/);
  process.env.RAZORPAY_CURRENCY = "EUR";
  expect(() => toCharge(50)).toThrow(/EUR/);
});
