import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { priceLines } from "../src/services/pricing.js";
import { app, as, clear, connect, Coupon, disconnect, makeProduct, makeShopper, request } from "./helpers/app.js";

beforeAll(connect);
beforeEach(clear);
afterAll(disconnect);

describe("priceLines", () => {
  test("adds tax and flat shipping", () => {
    expect(priceLines([{ price: 50, qty: 1 }])).toEqual({ subtotal: 50, couponDiscount: 0, tax: 4, shipping: 5.99, totalAmount: 59.99 });
  });

  test("ships free from $75 after the discount", () => {
    expect(priceLines([{ price: 75, qty: 1 }]).shipping).toBe(0);
    expect(priceLines([{ price: 74.99, qty: 1 }]).shipping).toBe(5.99);
  });

  test("repeated decimals don't drift", () => {
    expect(priceLines([{ price: 0.1, qty: 3 }]).subtotal).toBe(0.3);
    expect(priceLines([{ price: 19.99, qty: 3 }]).subtotal).toBe(59.97);
  });
});

describe("POST /checkout/quote", () => {
  test("prices a guest's items from the database and ignores any price they send", async () => {
    const product = await makeProduct({ price: 50 });
    const res = await request(app).post("/checkout/quote").send({ items: [{ productId: product.id, qty: 1, price: 0.01 }] });
    expect(res.status).toBe(200);
    expect(res.body.breakdown.totalAmount).toBe(59.99);
    expect(res.body.razorpay).toEqual({ currency: "INR", rate: 90, amount: 539_910 });
  });

  test("prices a signed-in user's cart with a coupon", async () => {
    const product = await makeProduct({ price: 50 });
    await makeShopper("sam", product._id, 2);
    await Coupon.create({ code: "TEN", type: "percent", value: 10, createdBy: "admin" });
    const res = await as("sam").post("/checkout/quote", { couponCode: "ten" });
    expect(res.body.breakdown).toEqual({ subtotal: 100, couponDiscount: 10, tax: 7.2, shipping: 0, totalAmount: 97.2 });
  });

  test.each([
    ["expired", { expiresAt: new Date(0) }, 400],
    ["used up", { maxUses: 1, usedCount: 1 }, 400],
    ["below its minimum", { minCartValue: 500 }, 400],
    ["switched off", { isActive: false }, 400],
  ])("refuses a coupon that is %s", async (_name, fields, status) => {
    const product = await makeProduct();
    await Coupon.create({ code: "NOPE", type: "fixed", value: 5, createdBy: "admin", ...fields });
    const res = await request(app).post("/checkout/quote").send({ couponCode: "NOPE", items: [{ productId: product.id, qty: 1 }] });
    expect(res.status).toBe(status);
  });

  test("needs either items or a signed-in user", async () => {
    expect((await request(app).post("/checkout/quote").send({})).status).toBe(401);
  });
});
