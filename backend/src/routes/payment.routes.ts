import { Router } from "express";
import * as payments from "../controllers/payment.controller.js";
import { couponLimiter } from "../middleware/rateLimiter.js";
import { optionalAuth, requireAuth } from "../middleware/verifyJWT.js";

export const paymentRoutes = Router();

// Called by the gateways, which sign their requests instead of signing in
paymentRoutes.post("/stripe/webhook", payments.stripeWebhook);
paymentRoutes.post("/razorpay/webhook", payments.razorpayWebhook);

paymentRoutes.use(requireAuth);
paymentRoutes.get("/validate-coupon", couponLimiter, payments.validateCoupon);
paymentRoutes.post("/stripe/create-intent", payments.stripeCreateIntent);
paymentRoutes.get("/razorpay/rate", payments.razorpayRate);
paymentRoutes.post("/razorpay/create-order", payments.razorpayCreateOrder);
paymentRoutes.post("/razorpay/verify", payments.razorpayVerify);

export const checkoutRoutes = Router();
checkoutRoutes.post("/quote", couponLimiter, optionalAuth, payments.getQuote);
