import { z } from "zod";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/apiError.js";
import { escapeRegex, idParams, route } from "../utils/route.js";

const SORTS = {
  newest: { createdAt: -1 },
  "price-asc": { price: 1 },
  "price-desc": { price: -1 },
  rating: { ratingAvg: -1, ratingCount: -1 },
} as const;
const price = z.preprocess((v) => v || undefined, z.coerce.number().min(0).optional());

/** Public list. Search matches part of a word in the name, category or tags. */
export const getProducts = route(
  {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(12),
      search: z.string().trim().max(100).default(""),
      category: z.string().trim().max(60).default(""),
      sort: z.enum(["newest", "price-asc", "price-desc", "rating"]).default("newest"),
      minPrice: price,
      maxPrice: price,
      inStock: z.enum(["true", "false"]).default("false"),
    }),
  },
  async ({ query: { page, limit, search, category, sort, minPrice, maxPrice, inStock } }) => {
    // Every word has to match somewhere, so "desk lamp" doesn't return every desk
    const words = search.split(/\s+/).filter(Boolean).slice(0, 8).map((word) => ({ $regex: escapeRegex(word), $options: "i" }));
    const filter = {
      isDeleted: false,
      ...(category && { category: { $regex: `^${escapeRegex(category)}$`, $options: "i" } }),
      ...((minPrice !== undefined || maxPrice !== undefined) && {
        price: { ...(minPrice !== undefined && { $gte: minPrice }), ...(maxPrice !== undefined && { $lte: maxPrice }) },
      }),
      ...(inStock === "true" && { stock: { $gt: 0 } }),
      ...(words.length && { $and: words.map((word) => ({ $or: [{ name: word }, { category: word }, { tags: word }] })) }),
    };
    const [products, total] = await Promise.all([
      // _id settles ties, so a product can't appear on two pages
      Product.find(filter).select("-reviews").sort({ ...SORTS[sort], _id: -1 }).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
    ]);
    return { products, totalPages: Math.ceil(total / limit), currentPage: page, total };
  },
);

/** Categories that have products, each with a count and a picture. */
export const getCategories = route({}, () =>
  Product.aggregate([
    { $match: { isDeleted: false, category: { $gt: "" } } },
    { $sort: { ratingAvg: -1, _id: 1 } },
    { $group: { _id: "$category", count: { $sum: 1 }, image: { $first: { $first: "$images" } } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, name: "$_id", count: 1, image: 1 } },
  ]));

export const getProductById = route({ params: idParams }, async ({ params }) => {
  const product = await Product.findOne({ _id: params.id, isDeleted: false });
  if (!product) throw new AppError(404, "Product not found");
  return product;
});

/* ── Admin. Fields arrive as text because the form also carries images. ── */

const tags = z.union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(",")).map((t) => t.trim()).filter(Boolean));
const number = (schema: z.ZodNumber) => z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().pipe(schema));

const fields = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  price: number(z.number().min(0).max(1_000_000)),
  description: z.string().trim().max(5000).optional(),
  stock: number(z.number().int().min(0)).optional(),
  category: z.string().trim().max(60).optional(),
  tags: tags.optional(),
});

export const createProduct = route({ body: fields }, async ({ body, user, res }) => {
  res.status(201);
  return Product.create({ ...body, images: res.locals.imageUrls, createdBy: user.username });
});

export const updateProduct = route({ params: idParams, body: fields.partial() }, async ({ params, body, res }) => {
  const images: string[] = res.locals.imageUrls;
  const product = await Product.findOneAndUpdate(
    { _id: params.id, isDeleted: false },
    { $set: { ...body, ...(images.length && { images }) } },
    { returnDocument: "after", runValidators: true },
  );
  if (!product) throw new AppError(404, "Product not found");
  return product;
});

/** Hides the product. Past orders still refer to it. */
export const deleteProduct = route({ params: idParams }, async ({ params }) => {
  const product = await Product.findByIdAndUpdate(params.id, { $set: { isDeleted: true } });
  if (!product) throw new AppError(404, "Product not found");
  return { message: "Product deleted" };
});
