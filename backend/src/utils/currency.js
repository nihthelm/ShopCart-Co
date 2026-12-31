// Shop prices are in USD. Razorpay test accounts charge in INR, so its total is
// converted at a fixed rate that is saved on the order. Set USD_INR_RATE to change it.
const DEFAULT_USD_INR_RATE = 92.5; // December 2026

const razorpayCurrency = () => {
  const currency = process.env.RAZORPAY_CURRENCY || "INR";
  if (currency === "USD") return { currency, rate: 1 };
  if (currency !== "INR") throw new Error(`No exchange rate for RAZORPAY_CURRENCY=${currency}`);

  const rate = Number(process.env.USD_INR_RATE || DEFAULT_USD_INR_RATE);
  if (!(rate > 0)) throw new Error("USD_INR_RATE must be a positive number");
  return { currency, rate };
};

/** Converts a USD total to the amount Razorpay expects, in paise or cents. */
const toCharge = (totalUsd) => {
  const { currency, rate } = razorpayCurrency();
  return { currency, rate, amount: Math.round(totalUsd * rate * 100) };
};

module.exports = { razorpayCurrency, toCharge };
