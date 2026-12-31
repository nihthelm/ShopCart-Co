const express = require("express");
const router  = express.Router();
const verifyJWT = require("../middleware/verifyJWT");
const {
  validateCoupon,
  stripeCreateIntent, stripeWebhook,
  razorpayRate, razorpayCreateOrder, razorpayVerify, razorpayWebhook,
} = require("../controllers/payment.controller");

/* ── Webhooks (no JWT; app.js keeps their raw body for signature checks) ── */
router.post("/stripe/webhook",   stripeWebhook);
router.post("/razorpay/webhook", razorpayWebhook);

/* ── Protected endpoints ── */
router.use(verifyJWT);

router.get("/validate-coupon", validateCoupon);

// Stripe
router.post("/stripe/create-intent", stripeCreateIntent);

// Razorpay
router.get("/razorpay/rate",          razorpayRate);
router.post("/razorpay/create-order", razorpayCreateOrder);
router.post("/razorpay/verify",       razorpayVerify);

module.exports = router;
