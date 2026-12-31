import { spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, expect, test } from "vitest";

// Runs the real server as its own process, because a crash can't be seen from inside the test.
const port = 20_000 + Math.floor(Math.random() * 20_000);
let server: ChildProcess;

const send = (path: string, { method = "GET", body, headers = {} }: { method?: string; body?: string | object; headers?: Record<string, string> } = {}) =>
  fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  }).then((r) => r.status, () => "no reply");

beforeAll(async () => {
  server = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("../src/server.ts", import.meta.url))], {
    cwd: tmpdir(), env: { ...process.env, PORT: String(port) }, stdio: "ignore",
  });
  for (let i = 0; i < 200; i++) {
    if ((await send("/health")) === 200) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
afterAll(() => { server.kill(); });

const authorization = `Bearer ${jwt.sign({ UserInfo: { username: "sam", roles: [2001, 5150] } }, "test-access-secret")}`;

test.each<[string, string, Parameters<typeof send>[1]]>([
  ["a malformed product ID", "/products/not-an-id", {}],
  ["a negative cart quantity", "/cart", { method: "POST", body: { productId: "a".repeat(24), qty: -1 }, headers: { authorization } }],
  ["an object as the username", "/auth/login", { method: "POST", body: { user: { $gt: "" }, pwd: "x" } }],
  ["an object as the reset email", "/auth/forgot-password", { method: "POST", body: { email: { $gt: "" } } }],
  ["an array as the password", "/auth/register", { method: "POST", body: { user: "sam", email: "a@b.co", pwd: ["x"] } }],
  ["an unknown status filter", "/orders/me?status=nonsense", { headers: { authorization } }],
  ["a negative page", "/products?page=-1", {}],
  ["a huge date range", "/admin/analytics?days=99999", { headers: { authorization } }],
  ["broken JSON", "/auth/login", { method: "POST", body: "{" }],
])("replies 400 and stays up after %s", async (_name, path, options) => {
  expect(await send(path, options)).toBe(400);
  expect(await send("/health")).toBe(200);
  expect(server.exitCode).toBeNull();
});
