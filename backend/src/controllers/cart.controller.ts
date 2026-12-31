import { z } from "zod";
import { Cart } from "../models/Cart.js";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/apiError.js";
import { objectId, route } from "../utils/route.js";

const item = z.object({ productId: objectId, qty: z.number().int().min(1).max(99) });

const availableStock = async (productId: string) => {
  const product = await Product.findOne({ _id: productId, isDeleted: false }).select("stock");
  if (!product) throw new AppError(404, "Product not found");
  return product.stock;
};
const checkStock = (wanted: number, stock: number) => {
  if (wanted > stock) throw new AppError(409, stock ? `Only ${stock} left in stock` : "Out of stock");
};

export const getCart = route({}, async ({ user }) => {
  const cart = await Cart.findOne({ user: user.username })
    .populate<{ items: { productId: { isDeleted: boolean } | null; qty: number }[] }>("items.productId", "-reviews").lean();
  // Leaves out products that have since been removed from the shop
  return { ...cart, items: (cart?.items ?? []).filter((i) => i.productId && !i.productId.isDeleted) };
});

export const addToCart = route({ body: item }, async ({ user, body, res }) => {
  const stock = await availableStock(body.productId);
  const cart = (await Cart.findOne({ user: user.username })) ?? new Cart({ user: user.username, items: [] });
  const existing = cart.items.find((i) => i.productId.toString() === body.productId);
  checkStock((existing?.qty ?? 0) + body.qty, stock);
  if (existing) existing.qty += body.qty;
  else cart.items.push(body);
  await cart.save();
  res.status(201);
  return cart;
});

/** Adds what a guest picked before signing in. Anything unavailable is left out, and quantities stop at what's in stock. */
export const mergeCart = route({ body: z.object({ items: z.array(item).max(100) }) }, async ({ user, body }) => {
  const products = await Product.find({ _id: { $in: body.items.map((i) => i.productId) }, isDeleted: false, stock: { $gt: 0 } }).select("stock");
  const stock = new Map(products.map((p) => [p.id as string, p.stock]));
  const cart = (await Cart.findOne({ user: user.username })) ?? new Cart({ user: user.username, items: [] });
  for (const { productId, qty } of body.items) {
    const available = stock.get(productId);
    if (!available) continue;
    const existing = cart.items.find((i) => i.productId.toString() === productId);
    // The larger of the two, so signing in twice doesn't double the cart
    if (existing) existing.qty = Math.min(Math.max(existing.qty, qty), available);
    else cart.items.push({ productId, qty: Math.min(qty, available) });
  }
  return cart.save();
});

export const updateCartItem = route({ body: item }, async ({ user, body }) => {
  checkStock(body.qty, await availableStock(body.productId));
  const cart = await Cart.findOneAndUpdate(
    { user: user.username, "items.productId": body.productId },
    { $set: { "items.$.qty": body.qty } },
    { returnDocument: "after" },
  );
  if (!cart) throw new AppError(404, "That item isn't in your cart");
  return cart;
});

export const removeFromCart = route({ params: z.object({ productId: objectId }) }, async ({ user, params }) => {
  const cart = await Cart.findOneAndUpdate(
    { user: user.username },
    { $pull: { items: { productId: params.productId } } },
    { returnDocument: "after" },
  );
  if (!cart) throw new AppError(404, "Your cart is empty");
  return cart;
});

export const clearCart = route({}, async ({ user, res }) => {
  await Cart.deleteOne({ user: user.username });
  res.sendStatus(204);
});
