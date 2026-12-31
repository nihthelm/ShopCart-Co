import type { ClientSession, Types } from "mongoose";
import { Cart } from "../models/Cart.js";
import { Coupon, couponDiscount, couponProblem, type CouponFields } from "../models/Coupon.js";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/apiError.js";

/* The only place that knows how a total is worked out. */
const TAX_RATE = 0.08;
const SHIPPING_FLAT = 5.99;
const FREE_SHIPPING_FROM = 75;

export interface Line { productId: Types.ObjectId; name: string; price: number; qty: number; image?: string }

const cents = (dollars: number) => Math.round(dollars * 100);

/** Works in whole cents, so repeated decimals can't add up to a wrong total. */
export const priceLines = (lines: Pick<Line, "price" | "qty">[], coupon?: CouponFields | null) => {
  const subtotal = lines.reduce((sum, line) => sum + cents(line.price) * line.qty, 0);
  const discount = coupon ? cents(couponDiscount(coupon, subtotal / 100)) : 0;
  const discounted = subtotal - discount;
  const tax = Math.round(discounted * TAX_RATE);
  const shipping = discounted >= cents(FREE_SHIPPING_FROM) ? 0 : cents(SHIPPING_FLAT);
  return {
    subtotal: subtotal / 100,
    couponDiscount: discount / 100,
    tax: tax / 100,
    shipping: shipping / 100,
    totalAmount: (discounted + tax + shipping) / 100,
  };
};

/** Turns product IDs and quantities into priced lines, using current database prices. */
export const loadLines = async (items: { productId: unknown; qty: number }[], session?: ClientSession): Promise<Line[]> => {
  if (!items.length) throw new AppError(400, "Cart is empty");
  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) }, isDeleted: false })
    .select("name price stock images").session(session ?? null);
  const byId = new Map(products.map((p) => [p.id as string, p]));
  return items.map(({ productId, qty }) => {
    const product = byId.get(String(productId));
    if (!product) throw new AppError(400, "A product in your cart is no longer available");
    if (product.stock < qty) throw new AppError(409, `Insufficient stock for "${product.name}"`);
    return { productId: product._id, name: product.name, price: product.price, qty, image: product.images[0] };
  });
};

export const loadCoupon = async (code: string | undefined, subtotal: number, session?: ClientSession) => {
  if (!code) return null;
  const coupon = await Coupon.findOne({ code: code.toUpperCase() }).session(session ?? null);
  if (!coupon) throw new AppError(404, "Coupon not found");
  const problem = couponProblem(coupon, subtotal);
  if (problem) throw new AppError(400, problem);
  return coupon;
};

export const quote = async (
  source: { username: string } | { items: { productId: string; qty: number }[] },
  couponCode?: string,
  session?: ClientSession,
) => {
  const items = "items" in source
    ? source.items
    : ((await Cart.findOne({ user: source.username }).session(session ?? null))?.items ?? []);
  const lines = await loadLines(items, session);
  const coupon = await loadCoupon(couponCode, priceLines(lines).subtotal, session);
  return { lines, couponCode: coupon?.code, breakdown: priceLines(lines, coupon) };
};
