import { model, Schema, Types } from "mongoose";

const cartItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const cartSchema = new Schema(
  {
    user: { type: String, required: true, unique: true }, // username
    items: [cartItemSchema],
  },
  { timestamps: true },
);

export type CartItem = { productId: Types.ObjectId; qty: number };
export const Cart = model("Cart", cartSchema);
