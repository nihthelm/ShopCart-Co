import { z } from "zod";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/apiError.js";
import { escapeRegex, idParams, route } from "../utils/route.js";

/** Public, newest first. Search uses the text index and falls back to a partial match on the name. */
export const getProducts = route(
  {
    query: z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(12),
      search: z.string().trim().max(100).default(""),
      category: z.string().trim().max(60).default(""),
    }),
  },
  async ({ query: { page, limit, search, category } }) => {
    const base = { isDeleted: false, ...(category && { category: { $regex: `^${escapeRegex(category)}$`, $options: "i" } }) };
    const find = async (filter: Record<string, unknown>, sort: Record<string, unknown>) => {
      const [products, total] = await Promise.all([
        Product.find(filter).select("-reviews").sort(sort as never).skip((page - 1) * limit).limit(limit),
        Product.countDocuments(filter),
      ]);
      return { products, totalPages: Math.ceil(total / limit), currentPage: page, total };
    };

    if (search) {
      const byText = await find({ ...base, $text: { $search: search } }, { score: { $meta: "textScore" } });
      if (byText.total) return byText;
      return find({ ...base, name: { $regex: escapeRegex(search), $options: "i" } }, { createdAt: -1 });
    }
    return find(base, { createdAt: -1 });
  },
);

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
