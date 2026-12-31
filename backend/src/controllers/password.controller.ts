import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { z } from "zod";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { mailer } from "../services/mail.js";
import { endAllSessions } from "../services/sessions.js";
import { AppError } from "../utils/apiError.js";
import { route } from "../utils/route.js";
import { newPassword } from "./auth.controller.js";

const HOUR_MS = 60 * 60 * 1000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export const forgotPassword = route(
  { body: z.object({ email: z.string().trim().toLowerCase().pipe(z.email()) }) },
  async ({ body, req }) => {
    const token = randomBytes(32).toString("hex");
    // Only the hash is stored, so a leaked database can't be used to reset passwords.
    const user = await User.findOneAndUpdate(
      { email: body.email, active: { $ne: false } },
      { $set: { passwordResetToken: hash(token), passwordResetExpires: new Date(Date.now() + HOUR_MS) } },
    );
    if (user) {
      // Not awaited: a slower reply would reveal that the email is registered.
      mailer.sendPasswordReset(body.email, `${env.FRONTEND_URL}/reset-password/${token}`)
        .catch((err: unknown) => req.log.error({ err }, "Password reset email failed"));
    }
    return { message: "If that email is registered you will receive a reset link shortly." };
  },
);

export const resetPassword = route(
  { params: z.object({ token: z.string().regex(/^[0-9a-f]{64}$/, "Reset link is invalid") }), body: z.object({ password: newPassword }) },
  async ({ params, body }) => {
    const user = await User.findOneAndUpdate(
      { passwordResetToken: hash(params.token), passwordResetExpires: { $gt: new Date() } },
      {
        $set: { password: await bcrypt.hash(body.password, 10) },
        $unset: { passwordResetToken: 1, passwordResetExpires: 1 },
      },
    );
    if (!user) throw new AppError(400, "Reset link is invalid or has expired");
    await endAllSessions(user._id);
    return { message: "Password reset successfully. You can now log in." };
  },
);
