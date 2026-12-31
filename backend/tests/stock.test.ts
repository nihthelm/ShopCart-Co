import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { releaseExpiredOrders } from "../src/services/orders.js";
import { as, clear, connect, Coupon, disconnect, fakeGateways, makeProduct, makeShopper, Order, Product, stripeEvent } from "./helpers/app.js";

let fakes: ReturnType<typeof fakeGateways>;
beforeAll(connect);
beforeEach(async () => { await clear(); fakes = fakeGateways(); });
afterAll(disconnect);

const stockOf = async (id: unknown) => (await Product.findById(id))!.stock;
const checkout = (user: string, body: object) => as(user).post("/payments/stripe/create-intent", body);

test("50 simultaneous checkouts for 10 units sell exactly 10", async () => {
  const product = await makeProduct({ stock: 10 });
  const shoppers = await Promise.all(Array.from({ length: 50 }, async (_, i) => ({ name: `buyer${i}`, body: await makeShopper(`buyer${i}`, product._id, 1) })));

  const statuses = await Promise.all(shoppers.map(async (s) => (await checkout(s.name, s.body)).status));

  expect(statuses.filter((s) => s === 200)).toHaveLength(10);
  expect(statuses.filter((s) => s === 409)).toHaveLength(40);
  expect(await stockOf(product._id)).toBe(0);
  expect(await Order.countDocuments({ stockReserved: true })).toBe(10);
});

test("a coupon limited to 3 uses is used 3 times when 10 shoppers arrive together", async () => {
  const product = await makeProduct({ stock: 100 });
  await Coupon.create({ code: "THREE", type: "fixed", value: 5, maxUses: 3, createdBy: "admin" });
  const shoppers = await Promise.all(Array.from({ length: 10 }, async (_, i) => ({ name: `buyer${i}`, body: await makeShopper(`buyer${i}`, product._id, 1) })));

  const statuses = await Promise.all(shoppers.map(async (s) => (await checkout(s.name, { ...s.body, couponCode: "THREE" })).status));

  expect(statuses.filter((s) => s === 200)).toHaveLength(3);
  expect((await Coupon.findOne({ code: "THREE" }))!.usedCount).toBe(3);
  expect(await stockOf(product._id)).toBe(97);
});

test("if one item is short, nothing in the order is taken", async () => {
  const lamp = await makeProduct({ stock: 5 });
  const mug = await makeProduct({ name: "Mug", stock: 5 });
  const body = await makeShopper("sam", lamp._id, 2);
  await as("sam").post("/cart", { productId: mug.id, qty: 5 });
  await Product.updateOne({ _id: mug._id }, { stock: 4 });

  expect((await checkout("sam", body)).status).toBe(409);
  expect(await stockOf(lamp._id)).toBe(5);
  expect(await stockOf(mug._id)).toBe(4);
  expect(await Order.countDocuments()).toBe(0);
});

test("trying to pay again replaces the earlier attempt", async () => {
  const product = await makeProduct({ stock: 2 });
  const body = await makeShopper("sam", product._id, 2);
  expect((await checkout("sam", body)).status).toBe(200);
  expect((await checkout("sam", body)).status).toBe(200);
  expect(await stockOf(product._id)).toBe(0);
  expect(await Order.countDocuments({ status: "pending" })).toBe(1);
});

test("stock goes back when the hold runs out, but not once paid", async () => {
  const product = await makeProduct({ stock: 10 });
  const paid = await checkout("sam", await makeShopper("sam", product._id, 2));
  await checkout("kim", await makeShopper("kim", product._id, 3));
  const { stripePaymentIntentId } = (await Order.findById(paid.body.orderId))!;
  await stripeEvent("payment_intent.succeeded", { id: stripePaymentIntentId });

  expect(await releaseExpiredOrders(Date.now() + 29 * 60_000)).toBe(0);
  expect(await releaseExpiredOrders(Date.now() + 31 * 60_000)).toBe(1);

  expect(await stockOf(product._id)).toBe(8);
  expect((await Order.findOne({ user: "kim" }))!.status).toBe("cancelled");
  expect(fakes.cancelIntent).toHaveBeenCalledOnce();
});

test("stock goes back when the payment provider can't be reached", async () => {
  const product = await makeProduct({ stock: 10 });
  fakes.intent.mockRejectedValueOnce(new Error("sk_test_secret is wrong"));
  const res = await checkout("sam", await makeShopper("sam", product._id, 2));
  expect(res.status).toBe(502);
  expect(res.text).not.toContain("sk_test_secret");
  expect(await stockOf(product._id)).toBe(10);
});

test("checkout needs one of the customer's own addresses", async () => {
  const product = await makeProduct();
  await makeShopper("sam", product._id);
  const kim = await makeShopper("kim", product._id);
  expect((await checkout("sam", {})).status).toBe(400);
  expect((await checkout("sam", kim)).status).toBe(400);
});
