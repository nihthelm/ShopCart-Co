import { useSyncExternalStore } from "react";
import type { Product } from "./types";

/* The cart of someone who hasn't signed in. It stays in this browser and moves to their account at login. */

export type CartProduct = Pick<Product, "_id" | "name" | "price" | "images" | "stock">;
export interface CartItem { product: CartProduct; qty: number }

const KEY = "shopcart.guest-cart";
const listeners = new Set<() => void>();

const read = (): CartItem[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((i): i is CartItem => Boolean(i?.product?._id) && i.qty > 0) : [];
  } catch {
    return [];
  }
};

let items = read();

export const saveGuestCart = (next: CartItem[]) => {
  items = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is off: keep it for this visit */ }
  listeners.forEach((listener) => listener());
};
export const guestCart = () => items;

export const useGuestCart = () =>
  useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, guestCart);

/** Empties the guest cart and returns what was in it. */
export const takeGuestCart = () => {
  const taken = items.map(({ product, qty }) => ({ productId: product._id, qty }));
  if (taken.length) saveGuestCart([]);
  return taken;
};
