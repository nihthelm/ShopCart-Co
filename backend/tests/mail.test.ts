import { beforeEach, expect, test, vi } from "vitest";
import { env } from "../src/config/env.js";
import { Order } from "../src/models/Order.js";
import { mailer } from "../src/services/mail.js";

const order = new Order({
  user: "sam", items: [{ productId: "0".repeat(24), name: "Lamp <b>& shade</b>", price: 50, qty: 2 }],
  subtotal: 100, totalAmount: 108,
});
beforeEach(() => { Object.assign(env, { BREVO_API_KEY: "key-1", EMAIL_FROM: "shop@example.com" }); });

test("emails go through Brevo when it's set up", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 201 }));
  await mailer.sendOrderConfirmation("sam@example.com", order);

  const [url, options] = fetch.mock.calls[0]!;
  expect(url).toBe("https://api.brevo.com/v3/smtp/email");
  expect(options!.headers).toMatchObject({ "api-key": "key-1" });
  const body = JSON.parse(options!.body as string);
  expect(body).toMatchObject({ sender: { email: "shop@example.com" }, to: [{ email: "sam@example.com" }] });
  expect(body.textContent).toContain("$108.00");
  expect(body.htmlContent).toContain(`/orders/${order.id}`);
  expect(body.htmlContent).not.toContain("<b>"); // names are shown as text, never as markup
});

test("a refused email is an error, so the job is tried again", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("bad sender", { status: 400 }));
  await expect(mailer.sendPasswordReset("sam@example.com", "http://x")).rejects.toThrow("Brevo replied 400");
});

test("email counts as off until a sender is set", () => {
  Object.assign(env, { EMAIL_FROM: undefined, SMTP_USER: undefined });
  expect(mailer.enabled).toBe(false);
});
