import type { RequestHandler } from "express";
import { env } from "../config/env.js";

/** How many more proxies a request passes when Render's static site forwards it. */
const EXTRA_PROXIES = 2;

/*
 * The site serves the API from its own address by forwarding /api/* to /<SITE_KEY>/api/*. Those requests pass more
 * proxies than direct ones, so the extra entries are dropped here and the visitor's address comes out right both ways.
 * Only the site knows the key: without one, a direct caller could add entries and choose its own address.
 */
export const fromSite: RequestHandler = (req, _res, next) => {
  const prefix = env.SITE_KEY && `/${env.SITE_KEY}`;
  if (prefix && req.url.startsWith(`${prefix}/`)) {
    req.url = req.url.slice(prefix.length);
    req.originalUrl = req.url; // keeps the key out of logs and alerts
    const addresses = req.get("x-forwarded-for")?.split(",") ?? [];
    req.headers["x-forwarded-for"] = addresses.slice(0, -EXTRA_PROXIES).join(",");
  }
  next();
};
