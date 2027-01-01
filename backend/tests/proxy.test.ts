import { afterAll, beforeAll, expect, test, vi } from "vitest";

vi.hoisted(() => { process.env.RENDER = "true"; });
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
