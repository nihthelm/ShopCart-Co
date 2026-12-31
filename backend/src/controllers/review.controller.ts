import { z } from "zod";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/apiError.js";
import { idParams, objectId, route } from "../utils/route.js";

/** Works the rating out from the stored reviews inside one update. */
const updateRating = (id: string) =>
  Product.findByIdAndUpdate(
    id,
    [{
      $set: {
        ratingCount: { $size: "$reviews" },
        ratingAvg: { $round: [{ $ifNull: [{ $avg: "$reviews.rating" }, 0] }, 1] },
      },
    }],
    { returnDocument: "after", updatePipeline: true },
  );

export const addReview = route(
  {
    params: idParams,
    body: z.object({ rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000).default("") }),
  },
  async ({ params, body, user, res }) => {
    if (!(await Product.exists({ _id: params.id, isDeleted: false }))) throw new AppError(404, "Product not found");
    const received = await Order.exists({ user: user.username, status: "delivered", "items.productId": params.id });
    if (!received) throw new AppError(403, "You can only review products you have received");

    const account = await User.findOne({ username: user.username }).select("_id");
    // The filter allows one review per customer, even if two arrive together
    const { modifiedCount } = await Product.updateOne(
      { _id: params.id, "reviews.username": { $ne: user.username } },
      { $push: { reviews: { userId: account!._id, username: user.username, ...body } } },
    );
    if (!modifiedCount) throw new AppError(409, "You have already reviewed this product");

    const product = await updateRating(params.id);
    res.status(201);
    return {
      ratingAvg: product!.ratingAvg, ratingCount: product!.ratingCount,
      review: product!.reviews.find((r) => r.username === user.username),
    };
  },
);

export const deleteReview = route({ params: idParams.extend({ reviewId: objectId }) }, async ({ params }) => {
  const { modifiedCount } = await Product.updateOne(
    { _id: params.id, "reviews._id": params.reviewId },
    { $pull: { reviews: { _id: params.reviewId } } },
  );
  if (!modifiedCount) throw new AppError(404, "Review not found");
  await updateRating(params.id);
  return { message: "Review removed" };
});
