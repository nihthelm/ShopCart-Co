import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import request from "supertest";
import { app, Cart, clear, connect, disconnect, makeProduct, Order, tokenFor } from "./helpers/app.mjs";

beforeAll(connect);
beforeEach(clear);
afterAll(disconnect);

test("an order can't be created without going through payment", async () => {
  const product = await makeProduct();
  await Cart.create({ user: "sam", items: [{ productId: product._id, qty: 1 }] });

  const res = await request(app).post("/orders").set("Authorization", tokenFor("sam")).send({});

  expect(res.status).toBe(404);
  expect(await Order.countDocuments()).toBe(0);
});
