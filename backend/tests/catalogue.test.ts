import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { ADMIN, app, as, Cart, clear, connect, disconnect, makeProduct, makeShopper, Order, Product, request, User } from "./helpers/app.js";

beforeAll(connect);
beforeEach(clear);
afterAll(disconnect);

const names = async (query: string) =>
  (await request(app).get(`/products?${query}`)).body.products.map((p: { name: string }) => p.name);

describe("product list", () => {
  beforeEach(async () => {
    await Product.create([
      { name: "Desk Lamp", price: 48, stock: 4, category: "Home", tags: ["lighting"], ratingAvg: 4.5, createdBy: "a" },
      { name: "Headphones", price: 129, stock: 0, category: "Audio", ratingAvg: 4.9, createdBy: "a" },
      { name: "Desk Mat", price: 32, stock: 9, category: "Home", ratingAvg: 3, createdBy: "a" },
      { name: "Old Radio", price: 20, stock: 1, category: "Audio", isDeleted: true, createdBy: "a" },
    ]);
  });

  test("search finds part of a word, in names, categories and tags", async () => {
    expect(await names("search=headph")).toEqual(["Headphones"]);
    expect(await names("search=light")).toEqual(["Desk Lamp"]);
    expect(await names("search=desk lam")).toEqual(["Desk Lamp"]);
    expect(await names("search=.*")).toEqual([]);
  });

  test("sorts and filters", async () => {
    expect(await names("sort=price-asc")).toEqual(["Desk Mat", "Desk Lamp", "Headphones"]);
    expect(await names("sort=rating")).toEqual(["Headphones", "Desk Lamp", "Desk Mat"]);
    expect(await names("sort=price-desc&inStock=true")).toEqual(["Desk Lamp", "Desk Mat"]);
    expect(await names("minPrice=40&maxPrice=100")).toEqual(["Desk Lamp"]);
    expect(await names("category=audio")).toEqual(["Headphones"]);
  });

  test("categories leave out removed products", async () => {
    const { body } = await request(app).get("/products/categories");
    expect(body).toMatchObject([{ name: "Home", count: 2 }, { name: "Audio", count: 1 }]);
  });
});

test("a guest cart merges without doubling or passing the stock limit", async () => {
  const lamp = await makeProduct({ stock: 5 });
  const mug = await makeProduct({ name: "Mug", stock: 2 });
  const gone = await makeProduct({ name: "Gone", stock: 0 });
  await makeShopper("sam", lamp._id, 2);
  const items = [{ productId: lamp.id, qty: 3 }, { productId: mug.id, qty: 9 }, { productId: gone.id, qty: 1 }];
  await as("sam").post("/cart/merge", { items });
  await as("sam").post("/cart/merge", { items });
  const cart = (await Cart.findOne({ user: "sam" }))!;
  expect(cart.items.map((i) => [i.productId.toString(), i.qty])).toEqual([[lamp.id, 3], [mug.id, 2]]);
});

describe("demo admin", () => {
  const DEMO = [2001, 3001];

  test("sees the admin pages with customer details hidden", async () => {
    const product = await makeProduct();
    await User.create({ username: "samantha", password: "x", email: "samantha@example.com", fullName: "Samantha Rao" });
    await Order.create({
      user: "samantha", items: [{ productId: product._id, name: "Desk lamp", price: 50, qty: 1 }], subtotal: 50, totalAmount: 59.99,
      transactionId: "pi_private", shippingAddress: { street: "1 High St", city: "Pune" },
    });
    const demo = as("demo", DEMO);
    const text = (await Promise.all(["/admin/users", "/admin/orders", "/admin/analytics", "/admin/stats", "/admin/coupons"].map((url) => demo.get(url))))
      .map((res) => { expect(res.status).toBe(200); return res.text; }).join();
    for (const secret of ["samantha", "Samantha", "Rao", "pi_private", "High St", "Pune"]) expect(text).not.toContain(secret);
    expect((await as("boss", ADMIN).get("/admin/users")).text).toContain("samantha@example.com");
  });

  test("can't change anything", async () => {
    const product = await makeProduct();
    const demo = as("demo", DEMO);
    const replies = await Promise.all([
      demo.post("/admin/coupons", { code: "FREE", type: "percent", value: 100 }),
      demo.delete(`/products/admin/${product.id}`),
      demo.put("/users/me", { currentPassword: "x", newPassword: "taken-over" }),
      demo.post("/cart", { productId: product.id, qty: 1 }),
      demo.patch(`/admin/orders/${product.id}/status`, { status: "refunded" }),
    ]);
    expect(replies.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    expect((await demo.post("/checkout/quote", { items: [{ productId: product.id, qty: 1 }] })).status).toBe(200);
  });
});
