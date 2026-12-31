import { afterAll, beforeAll, expect, test } from "vitest";
import { app, connect, disconnect, request } from "./helpers/app.js";

beforeAll(connect);
afterAll(disconnect);

const from = (ip: string) => request(app).post("/auth/login").set("X-Forwarded-For", ip).send({ user: "sam", pwd: "wrong" });

test("5 failed logins block that visitor but nobody else", async () => {
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await from("203.0.113.1")).status);
  expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  expect((await from("203.0.113.2")).status).toBe(401);
});

test("errors carry a request ID that matches the header, and hide internals", async () => {
  const res = await request(app).get("/products/not-an-id");
  expect(res.status).toBe(400);
  expect(res.body.requestId).toBe(res.get("X-Request-Id"));
  expect(res.body.message).toBe("id: Invalid ID");
});

test("readiness reports the database, and security headers are set", async () => {
  const res = await request(app).get("/api/health/ready");
  expect(res.body).toEqual({ status: "ready", database: "up" });
  expect(res.get("X-Content-Type-Options")).toBe("nosniff");
  expect(res.get("X-Powered-By")).toBeUndefined();
});

test("another website can't call the API from a browser", async () => {
  const res = await request(app).get("/products").set("Origin", "https://evil.example");
  expect(res.status).toBe(403);
  expect(res.get("Access-Control-Allow-Origin")).toBeUndefined();
});
