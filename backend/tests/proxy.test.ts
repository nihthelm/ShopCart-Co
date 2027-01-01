import { afterAll, beforeAll, expect, test, vi } from "vitest";

vi.hoisted(() => { process.env.RENDER = "true"; process.env.SITE_KEY = "test-site-key-0123456789"; });
const { app, connect, disconnect, request } = await import("./helpers/app.js");

beforeAll(connect);
afterAll(disconnect);

/** Render adds the visitor's address and two of its own, which change between requests. */
const login = (visitor: string, attempt: number, faked = "") =>
  request(app).post("/auth/login").set("X-Forwarded-For", `${faked}${visitor}, 172.70.0.${attempt}, 10.0.0.${attempt}`).send({ user: "sam", pwd: "wrong" });

test("behind Render, the login limit follows the visitor and ignores faked addresses", async () => {
  const statuses = [];
  for (let i = 1; i <= 6; i++) statuses.push((await login("203.0.113.1", i, `198.51.100.${i}, `)).status);
  expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  expect((await login("203.0.113.2", 7)).status).toBe(401);
});

test("requests forwarded by the site count by visitor too, in the same total as direct ones", async () => {
  const viaSite = (visitor: string, attempt: number, { key = "test-site-key-0123456789", faked = "" } = {}) =>
    request(app).post(`/${key}/api/auth/login`).send({ user: "sam", pwd: "wrong" })
      .set("X-Forwarded-For", `${faked}${visitor}, 172.70.0.${attempt}, 10.0.0.${attempt}, 172.71.0.${attempt}, 10.0.1.${attempt}`);
  const statuses = [];
  for (let i = 1; i <= 5; i++) statuses.push((await viaSite("203.0.113.10", i, { faked: `198.51.100.${i}, ` })).status);
  expect(statuses).toEqual([401, 401, 401, 401, 401]);
  expect((await viaSite("203.0.113.10", 6)).status).toBe(429);
  expect((await login("203.0.113.10", 7)).status).toBe(429);
  expect((await viaSite("203.0.113.11", 8)).status).toBe(401);
  expect((await viaSite("203.0.113.12", 9, { key: "wrong-site-key-0123456789" })).status).toBe(404);
});
