import { expect, test, type Page } from "@playwright/test";

const fitsScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const plus = (page: Page, name: string) => page.getByRole("button", { name: `Add ${name} to cart` });
const inCart = (page: Page, name: string) => page.getByRole("group", { name: `${name} in your cart` });

let pageErrors: string[];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
});
test.afterEach(() => { expect(pageErrors).toEqual([]); });

test("browse, filter and search", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("article").first()).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);

  await page.goto("/shop?category=Desk&sort=price-asc");
  await expect(page.getByText(/^\d+ products$/)).toBeVisible();
  const prices = (await page.locator("article").allInnerTexts()).map((text) => Number(/\$([\d.]+)/.exec(text)![1]));
  expect(prices).toEqual([...prices].sort((a, b) => a - b));

  await page.goto("/shop?search=bons");
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);
});

test("from a guest cart to checkout, and back by email", async ({ page }, info) => {
  await page.goto("/shop?category=Kitchen");
  for (let i = 0; i < 3; i++) await plus(page, "Striped Mug").click();
  await expect(inCart(page, "Striped Mug")).toContainText("3");
  await page.getByRole("button", { name: "Remove one Striped Mug" }).click();
  await expect(page.getByLabel("Cart, 2 items")).toBeVisible();

  await page.getByLabel("Cart, 2 items").click();
  await page.getByRole("button", { name: "Sign in to check out" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  const user = `${info.project.name}-${Date.now()}`;
  await page.getByLabel("Username", { exact: true }).fill(user);
  await page.getByLabel("Email").fill(`${user}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("password1");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByLabel("Cart, 2 items")).toBeVisible();
  await page.getByLabel("Coupon code").fill("WELCOME10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/discount/i).first()).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);

  // The login cookie belongs to the site's own address and scripts can't read it
  const cookie = (await page.context().cookies()).find((c) => c.name === "jwt");
  expect(cookie).toMatchObject({ domain: new URL(page.url()).hostname, httpOnly: true });
  await page.reload();
  await expect(page.getByLabel("Cart, 2 items")).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(`${user}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("password1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Cart, 2 items")).toBeVisible();
});

test("the demo admin can look but not change", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Look around the admin dashboard" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const path of ["/admin", "/admin/reports", "/admin/orders", "/admin/products", "/admin/users"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await fitsScreen(page), `${path} fits`).toBe(true);
  }
  await expect(page.getByRole("button", { name: /disable|enable/i })).toHaveCount(0);
});

test("a missing page says so, and deep links survive a reload", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByText(/find|not found/i).first()).toBeVisible();
  await page.goto("/shop");
  await page.reload();
  await expect(page.locator("article").first()).toBeVisible();
});
