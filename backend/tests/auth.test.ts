import jwt from "jsonwebtoken";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { mailer } from "../src/services/mail.js";
import { ADMIN, app, as, clear, connect, disconnect, request, Session, User } from "./helpers/app.js";

beforeAll(connect);
beforeEach(clear);
afterAll(disconnect);

const account = { user: "sam", pwd: "password1", email: "sam@example.com" };
// Each sign-up comes from its own address, so the sign-up limit isn't reached
let visitor = 0;
const register = (fields = {}) => request(app).post("/auth/register").set("X-Forwarded-For", `198.51.100.${++visitor}`).send({ ...account, ...fields });
const login = async (pwd = account.pwd) => {
  const res = await request(app).post("/auth/login").send({ user: "sam", pwd });
  return { status: res.status, cookie: (res.get("Set-Cookie")?.[0] ?? "").split(";")[0]!, header: res.get("Set-Cookie")?.[0] ?? "" };
};
const refresh = async (cookie: string) => {
  const res = await request(app).get("/auth/refresh").set("Cookie", cookie);
  return { status: res.status, body: res.body, cookie: (res.get("Set-Cookie")?.[0] ?? "").split(";")[0]! };
};

test("sign-up needs a unique username and email", async () => {
  expect((await register()).status).toBe(201);
  expect((await register({ email: "other@example.com" })).body.message).toBe("Username already exists");
  expect((await register({ user: "sam2", email: "SAM@example.com" })).body.message).toBe("Email already registered");
  expect((await register({ user: "kim", email: "nope" })).status).toBe(400);
  expect((await register({ user: "kim", email: "kim@example.com", pwd: "short" })).status).toBe(400);
});

test("signing in works with the username, or the email in any case", async () => {
  await register();
  const signIn = (user: string, pwd = account.pwd) => request(app).post("/auth/login").send({ user, pwd });
  for (const user of ["sam", "sam@example.com", " Sam@Example.com "]) {
    const res = await signIn(user);
    expect(res.status).toBe(200);
    expect((jwt.decode(res.body.accessToken) as { UserInfo: { username: string } }).UserInfo.username).toBe("sam");
  }
  const wrong = await signIn("sam@example.com", "wrong"), unknown = await signIn("nobody@example.com");
  expect([wrong.status, unknown.status]).toEqual([401, 401]);
  expect(wrong.body.message).toBe(unknown.body.message);
});

test("the refresh cookie is HTTP-only for 7 days, and only a hash is stored", async () => {
  await register();
  const { header, cookie } = await login();
  expect(header).toMatch(/HttpOnly/);
  expect(header).toMatch(/Secure/);
  expect(header).toMatch(/SameSite=Lax/);
  expect(header).toMatch(/Max-Age=604800/);
  const session = (await Session.findOne().lean())!;
  expect(JSON.stringify(session)).not.toContain(cookie.split(".")[1]);
});

test("each refresh replaces the token, and reusing an old one ends the session", async () => {
  await register();
  const first = await login();
  const second = await refresh(first.cookie);
  expect(second.status).toBe(200);
  expect(second.cookie).not.toBe(first.cookie);

  await Session.updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) });
  expect((await refresh(first.cookie)).status).toBe(401);
  expect((await refresh(second.cookie)).status).toBe(401);
});

test("two tabs refreshing at the same moment both stay signed in", async () => {
  await register();
  const { cookie } = await login();
  const replies = await Promise.all([refresh(cookie), refresh(cookie)]);
  expect(replies.map((r) => r.status)).toEqual([200, 200]);
  expect(replies.filter((r) => r.cookie)).toHaveLength(1);
});

test("a second device doesn't sign out the first, and logging out ends only that device", async () => {
  await register();
  const laptop = await login();
  const phone = await login();
  await request(app).post("/auth/logout").set("Cookie", phone.cookie);
  expect((await refresh(phone.cookie)).status).toBe(401);
  expect((await refresh(laptop.cookie)).status).toBe(200);
});

test("a disabled user can't refresh or log in", async () => {
  await register();
  const { cookie } = await login();
  const user = (await User.findOne({ username: "sam" }))!;
  expect((await as("boss", ADMIN).patch(`/admin/users/${user.id}/disable`)).status).toBe(200);
  expect((await refresh(cookie)).status).toBe(401);
  expect((await login()).status).toBe(401);
});

test("a password reset works once, ends every session and stores only a hash", async () => {
  const send = vi.spyOn(mailer, "sendPasswordReset").mockResolvedValue(undefined);
  await register();
  const { cookie } = await login();
  await request(app).post("/auth/forgot-password").send({ email: "sam@example.com" });
  const token = send.mock.calls[0]![1].split("/").at(-1)!;
  expect(JSON.stringify(await User.findOne().lean())).not.toContain(token);

  const reset = () => request(app).post(`/auth/reset-password/${token}`).send({ password: "new-password" });
  expect((await reset()).status).toBe(200);
  expect((await reset()).status).toBe(400);
  expect((await refresh(cookie)).status).toBe(401);
  expect((await login("new-password")).status).toBe(200);
});

test("an unknown email gets the same reply and no message", async () => {
  const send = vi.spyOn(mailer, "sendPasswordReset").mockResolvedValue(undefined);
  await register();
  const known = await request(app).post("/auth/forgot-password").send({ email: "sam@example.com" });
  const unknown = await request(app).post("/auth/forgot-password").send({ email: "nobody@example.com" });
  expect(unknown.body).toEqual(known.body);
  expect(send).toHaveBeenCalledOnce();
});
