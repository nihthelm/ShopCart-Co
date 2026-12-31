import { model, Schema } from "mongoose";

const addressSchema = new Schema({
  label: { type: String, default: "Home" },
  street: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  zip: { type: String, required: true },
  country: { type: String, default: "US" },
  isDefault: { type: Boolean, default: false },
});

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    roles: { User: { type: Number, default: 2001 }, Demo: Number, Admin: Number },
    active: { type: Boolean, default: true },
    email: { type: String, trim: true, lowercase: true },
    fullName: { type: String, trim: true },
    addresses: [addressSchema],
    wishlist: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    passwordResetToken: String, // SHA-256 of the emailed token
    passwordResetExpires: Date,
  },
  { timestamps: true },
);

// Older accounts may have no email, so only real addresses have to be unique.
userSchema.index(
  { email: 1 },
  { name: "email_unique", unique: true, partialFilterExpression: { email: { $gt: "" } } },
);

export const User = model("User", userSchema);

export const roleList = (roles?: { User?: number | null; Demo?: number | null; Admin?: number | null } | null) =>
  [roles?.User, roles?.Demo, roles?.Admin].filter((role): role is number => typeof role === "number");
