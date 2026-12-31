import { model, Schema } from "mongoose";

const reviewSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    username: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    description: String,
    category: { type: String, trim: true, index: true },
    tags: [String],
    images: [String], // Cloudinary URLs
    stock: { type: Number, default: 0, min: 0 },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: true },

    // Kept on the product so lists don't need to load reviews
    reviews: [reviewSchema],
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

productSchema.index({ name: "text", description: "text" });
productSchema.index({ category: 1, isDeleted: 1 });
productSchema.index({ price: 1, isDeleted: 1 });
productSchema.index({ stock: 1 });

export const Product = model("Product", productSchema);
