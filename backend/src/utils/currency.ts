import { env } from "../config/env.js";

// Shop prices are in USD. Razorpay test accounts charge in INR, so its total is
// converted at a fixed rate that is saved on the order.
export const razorpayCurrency = () => ({
  currency: env.RAZORPAY_CURRENCY,
  rate: env.RAZORPAY_CURRENCY === "USD" ? 1 : env.USD_INR_RATE,
});

/** Converts a USD total to the amount Razorpay expects, in paise or cents. */
export const toRazorpayCharge = (totalUsd: number) => {
  const { currency, rate } = razorpayCurrency();
  return { currency, rate, amount: Math.round(totalUsd * rate * 100) };
};
