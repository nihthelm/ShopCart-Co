import { model, Schema, type InferSchemaType } from "mongoose";

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ["percent", "fixed"], required: true },
    value: { type: Number, required: true, min: 0 },
    minCartValue: { type: Number, default: 0, min: 0 },
    maxUses: { type: Number, default: null },
    usedCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String, required: true },
  },
  { timestamps: true },
);

couponSchema.index({ isActive: 1, expiresAt: 1 });

export type CouponFields = InferSchemaType<typeof couponSchema>;
export const Coupon = model("Coupon", couponSchema);

/** Why a coupon can't be used on this subtotal, or null if it can. */
export const couponProblem = (coupon: CouponFields, subtotal: number): string | null => {
  if (!coupon.isActive) return "Coupon is inactive";
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return "Coupon has expired";
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) return "Coupon usage limit reached";
  if (subtotal < coupon.minCartValue) return `Minimum cart value $${coupon.minCartValue.toFixed(2)} required`;
  return null;
};

export const couponDiscount = (coupon: CouponFields, subtotal: number) =>
  Math.min(subtotal, coupon.type === "percent" ? (subtotal * coupon.value) / 100 : coupon.value);
