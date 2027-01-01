import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { alerts } from "../config/alerts.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/apiError.js";

/** Decides what the client is told. Anything unrecognised is our fault and stays a plain 500. */
const describe = (err: unknown): { status: number; message: string; fields?: { path: string; message: string }[] } => {
  if (err instanceof AppError) return { status: err.status, message: err.message };
  if (err instanceof ZodError) {
    const fields = err.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
    const first = fields[0];
    return { status: 400, message: first ? [first.path, first.message].filter(Boolean).join(": ") : "Invalid request", fields };
  }
  if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) return { status: 400, message: "Invalid data" };
  if (err instanceof MulterError) return { status: 400, message: err.message };
  if ((err as { code?: unknown })?.code === 11000) return { status: 409, message: "That already exists" };
  // Errors from Express itself, such as malformed JSON
  const status = (err as { status?: unknown })?.status;
  if (typeof status === "number" && status >= 400 && status < 500) return { status, message: "Invalid request" };
  return { status: 500, message: env.NODE_ENV === "production" ? "Something went wrong" : String((err as Error)?.message ?? err) };
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const { status, ...body } = describe(err);
  if (status >= 500) {
    req.log.error({ err }, "Request failed");
    alerts.send(err, { requestId: String(req.id), method: req.method, route: req.originalUrl.split("?")[0]!.replace(/[0-9a-f]{24,}/gi, ":id") });
  }
  res.status(status).json({ ...body, requestId: req.id });
};
