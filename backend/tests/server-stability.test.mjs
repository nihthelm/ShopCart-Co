import { afterAll, beforeAll, expect, test } from "vitest";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { tokenFor } from "./helpers/app.mjs";

// Runs the real server as its own process, because a crash can't be seen from inside the test.
const port = 20_000 + Math.floor(Math.random() * 20_000);
const base = `http://127.0.0.1:${port}`;
let server;

const send = (path, { method = "GET", body, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  }).then((r) => r.status, () => "no reply");

const start = async () => {
  server = spawn(process.execPath, [fileURLToPath(new URL("../src/server.js", import.meta.url))], {
    cwd: tmpdir(), env: { ...process.env, PORT: String(port) }, stdio: "ignore",
  });
  for (let i = 0; i < 100; i++) {
    if ((await send("/health")) === 200) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
};

beforeAll(start);
afterAll(() => server.kill());

test.each([
  ["a malformed product ID", "/products/not-an-id", {}],
  ["a negative cart quantity", "/cart", { method: "POST", body: { productId: "x", qty: -1 }, headers: { authorization: tokenFor("sam") } }],
  ["an object as the username", "/auth/login", { method: "POST", body: { user: { $gt: "" }, pwd: "x" } }],
  ["an object as the reset email", "/auth/forgot-password", { method: "POST", body: { email: { $gt: "" } } }],
  ["an array as the password", "/auth/register", { method: "POST", body: { user: "sam", pwd: ["x"] } }],
])("replies 400 and stays up after %s", async (_name, path, options) => {
  if (server.exitCode !== null) await start();
  expect(await send(path, options)).toBe(400);
  expect(await send("/health")).toBe(200);
});
