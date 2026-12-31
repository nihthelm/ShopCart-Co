import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import type { OrderDoc } from "../models/Order.js";

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (value: number) => `$${value.toFixed(2)}`;

interface Email { to: string; subject: string; text: string; html: string }

/** Sends over HTTPS, for hosts that block the SMTP ports. */
const sendWithBrevo = async ({ to, subject, text, html }: Email) => {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "ShopCart Co.", email: env.EMAIL_FROM }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Brevo replied ${response.status}: ${(await response.text()).slice(0, 200)}`);
};

const sendWithSmtp = async (email: Email) => {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10_000,
  });
  await transport.sendMail({ ...email, from: `"ShopCart Co." <${env.EMAIL_FROM ?? env.SMTP_USER}>` });
};

const hasBrevo = () => Boolean(env.BREVO_API_KEY && env.EMAIL_FROM);
const hasSmtp = () => Boolean(env.SMTP_USER && env.SMTP_PASS);

const send = (email: Email) => {
  if (hasBrevo()) return sendWithBrevo(email);
  if (hasSmtp()) return sendWithSmtp(email);
  throw new Error("Email isn't set up: BREVO_API_KEY with EMAIL_FROM, or SMTP_USER with SMTP_PASS");
};

export const mailer = {
  get enabled() { return hasBrevo() || hasSmtp(); },

  async sendOrderConfirmation(to: string, order: OrderDoc) {
    const number = `#${order.id.slice(-8).toUpperCase()}`;
    const url = `${env.FRONTEND_URL}/orders/${order.id}`;
    await send({
      to,
      subject: `Your ShopCart order ${number}`,
      text: `Thank you for your order ${number}.\n\n${order.items.map((i) => `${i.qty} x ${i.name}  ${money(i.price * i.qty)}`).join("\n")}\n\nTotal: ${money(order.totalAmount)}\n\nFollow it and download your invoice: ${url}`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1c1c1c">
          <h2 style="margin:0 0 12px">Thank you for your order</h2>
          <p style="line-height:1.5">We're getting order ${number} ready.</p>
          <table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px">
            ${order.items.map((i) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e3dc">${escapeHtml(i.name)} × ${i.qty}</td><td style="padding:10px 0;border-bottom:1px solid #e2e3dc;text-align:right">${money(i.price * i.qty)}</td></tr>`).join("")}
            <tr><td style="padding:12px 0"><strong>Total, with tax and shipping</strong></td><td style="padding:12px 0;text-align:right"><strong>${money(order.totalAmount)}</strong></td></tr>
          </table>
          <p style="margin:28px 0"><a href="${url}" style="background:#1d5c45;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px">View your order</a></p>
          <p style="font-size:13px;color:#666;line-height:1.5">Your invoice is on the order page.</p>
        </div>`,
    });
  },

  async sendPasswordReset(to: string, url: string) {
    await send({
      to,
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
