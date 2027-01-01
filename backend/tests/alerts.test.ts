import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

// Stands in for Sentry and keeps what it receives
const received: string[] = [];
const sentry = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => { body += chunk; }).on("end", () => { received.push(body); res.end("{}"); });
});
await new Promise<void>((resolve) => { sentry.listen(0, "127.0.0.1", resolve); });
process.env.SENTRY_DSN = `http://key@127.0.0.1:${(sentry.address() as AddressInfo).port}/1`;
const { app, connect, disconnect, request, User } = await import("./helpers/app.js");
const { alerts } = await import("../src/config/alerts.js");

beforeAll(connect);
afterAll(async () => { await disconnect(); sentry.close(); });

test("an unexpected error is reported with its request ID and nothing private", async () => {
  // Random, because reports include nearby source code and this file is part of it here
  const [token, query, cookie, access, password] = Array.from({ length: 5 }, () => randomBytes(32).toString("hex"));
  const address = `203.0.113.${100 + Math.floor(Math.random() * 100)}`;
  vi.spyOn(User, "findOneAndUpdate").mockImplementation(() => { throw new Error("database exploded"); });
  const res = await request(app).post(`/auth/reset-password/${token}?from=${query}`)
    .set("Cookie", `jwt=${cookie}`).set("Authorization", `Bearer ${access}`).set("X-Forwarded-For", address)
    .send({ password });
  expect(res.status).toBe(500);
  await alerts.flush();

  expect(received).toHaveLength(1);
  expect(received[0]).toContain("database exploded");
  expect(received[0]).toContain(res.body.requestId);
  expect(received[0]).toContain("/auth/reset-password/:id");
  for (const secret of [token, query, cookie, access, password, address]) expect(received[0]).not.toContain(secret);
});

test("mistakes by the visitor are not reported", async () => {
  received.length = 0;
  expect((await request(app).get("/products/not-an-id")).status).toBe(400);
  expect((await request(app).get("/nothing-here")).status).toBe(404);
  await alerts.flush();
  expect(received).toHaveLength(0);
});
