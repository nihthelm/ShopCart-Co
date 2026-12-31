import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { ROLES } from "../config/roles.js";
import { AppError } from "../utils/apiError.js";

const payload = z.object({ UserInfo: z.object({ username: z.string(), roles: z.array(z.number()) }) });

export const isDemo = (user?: { roles: number[] }) => Boolean(user?.roles.includes(ROLES.Demo));

/** Requires a valid access token. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
  if (!token) throw new AppError(401, "Please sign in");
  try {
    req.user = payload.parse(jwt.verify(token, env.ACCESS_TOKEN_SECRET, { algorithms: ["HS256"] })).UserInfo;
  } catch {
    throw new AppError(401, "Your session has expired");
  }
  // The demo password is public, so nothing done with it may change data. Quotes only calculate.
  if (isDemo(req.user) && req.method !== "GET" && !req.originalUrl.endsWith("/checkout/quote")) {
    throw new AppError(403, "The demo account is read-only");
  }
  next();
};

/** Requires one of these roles. Use after requireAuth. */
export const requireRole = (...allowed: number[]): RequestHandler => (req, _res, next) => {
  if (!req.user?.roles.some((role) => allowed.includes(role))) throw new AppError(403, "You don't have access to this");
  next();
};

/** Reads the access token if there is one, and lets guests through. */
export const optionalAuth: RequestHandler = (req, res, next) =>
  req.headers.authorization ? requireAuth(req, res, next) : next();
