import { z } from "zod";
import { Coupon } from "../models/Coupon.js";
import { AppError } from "../utils/apiError.js";
import { idParams, paging, route } from "../utils/route.js";

/** Empty form fields mean "no limit". */
const nullable = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? null : v), schema.nullable());

const fields = z.object({
  type: z.enum(["percent", "fixed"]),
  value: z.coerce.number().positive(),
  minCartValue: z.preprocess((v) => (v === "" || v === null ? 0 : v), z.coerce.number().min(0)).optional(),
  maxUses: nullable(z.coerce.number().int().min(1)).optional(),
  expiresAt: nullable(z.coerce.date()).optional(),
  isActive: z.boolean().optional(),
});
const percentCheck = (c: { type?: string; value?: number }) => !(c.type === "percent" && (c.value ?? 0) > 100);
const percentMessage = "Percent discount cannot exceed 100";

export const getCoupons = route({ query: paging }, async ({ query: { page, limit } }) => {
  const [coupons, total] = await Promise.all([
    Coupon.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Coupon.countDocuments(),
  ]);
  return { coupons, total };
});

export const createCoupon = route(
  { body: fields.extend({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,40}$/, "Use letters, numbers, dashes or underscores") }).refine(percentCheck, percentMessage) },
  async ({ body, user, res }) => {
    res.status(201);
    return Coupon.create({ ...body, createdBy: user.username });
  },
);

export const updateCoupon = route({ params: idParams, body: fields.partial() }, async ({ params, body }) => {
  const coupon = await Coupon.findById(params.id);
  if (!coupon) throw new AppError(404, "Coupon not found");
  coupon.set(body);
  if (!percentCheck(coupon)) throw new AppError(400, percentMessage);
  return coupon.save();
});

export const deleteCoupon = route({ params: idParams }, async ({ params }) => {
  const { deletedCount } = await Coupon.deleteOne({ _id: params.id });
  if (!deletedCount) throw new AppError(404, "Coupon not found");
  return { message: "Coupon deleted" };
});
