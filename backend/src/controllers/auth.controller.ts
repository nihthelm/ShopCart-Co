import bcrypt from "bcrypt";
import { z } from "zod";
import { ROLES } from "../config/roles.js";
import { User } from "../models/User.js";
import { clearCookie, endSession, refreshSession, startSession } from "../services/sessions.js";
import { AppError } from "../utils/apiError.js";
import { route } from "../utils/route.js";

// bcrypt ignores everything after 72 bytes
export const newPassword = z.string().min(8, "Password must be at least 8 characters").max(72);

export const register = route(
  {
    body: z.object({
      user: z.string().trim().regex(/^[\w.-]{3,30}$/, "Username must be 3 to 30 letters, numbers, dots, dashes or underscores"),
      email: z.string().trim().toLowerCase().pipe(z.email("Please enter a valid email")),
      pwd: newPassword,
    }),
  },
  async ({ body, res }) => {
    const taken = await User.findOne({ $or: [{ username: body.user }, { email: body.email }] }).select("username");
    if (taken) throw new AppError(409, taken.username === body.user ? "Username already exists" : "Email already registered");
    await User.create({
      username: body.user, email: body.email,
      password: await bcrypt.hash(body.pwd, 10),
      roles: { User: ROLES.User },
    });
    res.status(201);
    return { message: "User registered successfully" };
  },
);

// Compared against when the account doesn't exist, so both cases take the same time
const decoy = bcrypt.hashSync("no such user", 10);

export const login = route(
  { body: z.object({ user: z.string().trim().min(1), pwd: z.string().min(1) }) },
  async ({ body, req, res }) => {
    // Usernames can't contain @, so an email never matches someone else's username
    const user = await User.findOne(body.user.includes("@") ? { email: body.user.toLowerCase() } : { username: body.user });
    const matches = await bcrypt.compare(body.pwd, user?.password ?? decoy);
    if (!user || !matches || user.active === false) throw new AppError(401, "Incorrect username, email or password");
    return { accessToken: await startSession(req, res, user) };
  },
);

export const refresh = route({}, async ({ req, res }) => ({ accessToken: await refreshSession(req, res) }));

export const logout = route({}, async ({ req, res }) => {
  await endSession(req, res);
  clearCookie(res);
  res.sendStatus(204);
});
