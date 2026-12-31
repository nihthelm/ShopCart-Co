import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = () => {
  if (!env.SMTP_USER || !env.SMTP_PASS) throw new Error("SMTP_USER and SMTP_PASS are not set");
  return nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
};

export const mailer = {
  async sendPasswordReset(to: string, url: string) {
    await transporter().sendMail({
      from: `"ShopCart Co." <${env.SMTP_USER}>`, to,
      subject: "Reset your ShopCart password",
      text: `Choose a new password here. The link works for 1 hour:\n\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1c1c1c">
          <h2 style="margin:0 0 12px">Reset your password</h2>
          <p style="line-height:1.5">Choose a new password with the button below. The link works for 1 hour.</p>
          <p style="margin:28px 0"><a href="${url}" style="background:#1c1c1c;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px">Choose a new password</a></p>
          <p style="font-size:13px;color:#666;line-height:1.5">If you didn't ask for this, you can ignore this email. Your password won't change.</p>
        </div>`,
    });
  },
};
