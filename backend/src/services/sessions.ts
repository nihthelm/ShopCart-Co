import { createHmac, randomBytes } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { isValidObjectId, type Types } from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { Session } from "../models/Session.js";
import { roleList, User } from "../models/User.js";
import { AppError } from "../utils/apiError.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Two tabs can refresh at the same moment, so the token just replaced still works briefly. */
const GRACE_MS = 10_000;
const COOKIE = "jwt";
const cookieOptions: CookieOptions = { httpOnly: true, secure: true, sameSite: "none" };

const hash = (secret: string) => createHmac("sha256", env.REFRESH_TOKEN_SECRET).update(secret).digest("hex");
const newSecret = () => randomBytes(32).toString("base64url");
const setCookie = (res: Response, id: unknown, secret: string) =>
  res.cookie(COOKIE, `${id}.${secret}`, { ...cookieOptions, maxAge: WEEK_MS });
export const clearCookie = (res: Response) => res.clearCookie(COOKIE, cookieOptions);

const readCookie = (req: Request) => {
  const value: unknown = req.cookies?.[COOKIE];
  const [id, secret, extra] = typeof value === "string" ? value.split(".") : [];
  return id && secret && !extra && isValidObjectId(id) ? { id, secret } : null;
};

const accessToken = (user: { username: string; roles?: Parameters<typeof roleList>[0] }) =>
  jwt.sign({ UserInfo: { username: user.username, roles: roleList(user.roles) } }, env.ACCESS_TOKEN_SECRET, { expiresIn: "15m" });

export const startSession = async (req: Request, res: Response, user: { _id: Types.ObjectId; username: string; roles?: Parameters<typeof roleList>[0] }) => {
  const secret = newSecret();
  const session = await Session.create({
    user: user._id, tokenHash: hash(secret),
    userAgent: req.get("user-agent")?.slice(0, 200),
    expiresAt: new Date(Date.now() + WEEK_MS),
  });
  setCookie(res, session.id, secret);
  return accessToken(user);
};

/** Swaps the refresh token for a new one and returns a new access token. */
export const refreshSession = async (req: Request, res: Response) => {
  const cookie = readCookie(req);
  if (!cookie) throw new AppError(401, "Please sign in");

  const presented = hash(cookie.secret);
  const secret = newSecret();
  let session = await Session.findOneAndUpdate(
    { _id: cookie.id, tokenHash: presented, expiresAt: { $gt: new Date() } },
    { $set: { tokenHash: hash(secret), previousHash: presented, rotatedAt: new Date(), expiresAt: new Date(Date.now() + WEEK_MS) } },
    { returnDocument: "after" },
  );
  if (session) {
    setCookie(res, session.id, secret);
  } else {
    session = await Session.findOne({ _id: cookie.id, previousHash: presented, rotatedAt: { $gt: new Date(Date.now() - GRACE_MS) } });
    if (!session) {
      // An already-replaced token was used again, so it may be stolen: end the whole session.
      const { deletedCount } = await Session.deleteOne({ _id: cookie.id });
      if (deletedCount) logger.warn({ sessionId: cookie.id }, "Refresh token reused, session ended");
      clearCookie(res);
      throw new AppError(401, "Please sign in again");
    }
  }

  const user = await User.findById(session.user).select("username roles active");
  if (!user || user.active === false) {
    await endAllSessions(session.user);
    clearCookie(res);
    throw new AppError(401, "Please sign in again");
  }
  return accessToken(user);
};

export const endSession = async (req: Request, res: Response) => {
  const cookie = readCookie(req);
  if (cookie) await Session.deleteOne({ _id: cookie.id, $or: [{ tokenHash: hash(cookie.secret) }, { previousHash: hash(cookie.secret) }] });
  clearCookie(res);
};

export const endAllSessions = (userId: Types.ObjectId) => Session.deleteMany({ user: userId });
