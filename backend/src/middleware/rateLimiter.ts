import { rateLimit } from "express-rate-limit";

const MINUTE = 60_000;
const perVisitor = (limit: number, windowMs: number, message: string, skipSuccessfulRequests = false) =>
  rateLimit({ windowMs, limit, skipSuccessfulRequests, message: { message }, standardHeaders: "draft-8", legacyHeaders: false });

/** Counts only failed logins, so signing in normally never locks anyone out. */
export const loginLimiter = perVisitor(5, 15 * MINUTE, "Too many failed logins. Please try again in 15 minutes.", true);
export const registerLimiter = perVisitor(10, 60 * MINUTE, "Too many sign-ups. Please try again later.");
export const passwordLimiter = perVisitor(5, 60 * MINUTE, "Too many password requests. Please try again later.");
export const refreshLimiter = perVisitor(120, 15 * MINUTE, "Too many requests. Please try again later.");
export const couponLimiter = perVisitor(60, 15 * MINUTE, "Too many requests. Please try again later.");
