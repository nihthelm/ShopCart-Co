import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => STATUS_TRANSITIONS[from]?.includes(to) ?? false;

const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    qty: { type: Number, required: true, min: 1 },
    image: String,
  },
  { _id: false },
);

const shippingAddressSchema = new Schema(
  { label: String, street: String, city: String, state: String, zip: String, country: { type: String, default: "US" } },
  { _id: false },
);

const orderSchema = new Schema(
  {
    user: { type: String, required: true },
    items: [orderItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    shipping: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    shippingAddress: shippingAddressSchema,
    status: { type: String, enum: ORDER_STATUSES, default: "pending" },
    paymentMethod: { type: String, enum: ["card", "razorpay"], default: "card" },
    // "refunding" means the gateway has been asked and hasn't confirmed yet
    paymentStatus: { type: String, enum: ["unpaid", "paid", "refunding", "refunded"], default: "unpaid" },
    stripePaymentIntentId: String,
    razorpayOrderId: String,
    transactionId: String,
    paidAt: Date,
    refundedAt: Date,
    /** Where the invoice is stored, once it has been made. */
    invoiceKey: String,
    couponCode: String,
    couponDiscount: { type: Number, default: 0 },
    adminNote: String,

    // What the gateway was asked to charge, which may differ from the USD total
    chargeCurrency: String,
    chargeAmount: { type: Number, min: 0 }, // smallest unit: cents or paise
    exchangeRate: { type: Number, min: 0 }, // units of chargeCurrency per 1 USD

    /** True while this order's items are taken out of stock and can still be put back. */
    stockReserved: { type: Boolean, default: false },
    reservedUntil: Date,
    /** The status the order gets once its refund completes. */
    refundTo: { type: String, enum: ["cancelled", "refunded"] },
  },
  { timestamps: true },
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ stripePaymentIntentId: 1 }, { sparse: true, unique: true });
orderSchema.index({ razorpayOrderId: 1 }, { sparse: true, unique: true });
orderSchema.index({ transactionId: 1 }, { sparse: true });

export type OrderDoc = HydratedDocument<InferSchemaType<typeof orderSchema>>;
export const Order = model("Order", orderSchema);
