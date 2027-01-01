import "dotenv/config";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { cloudinary } from "../src/config/cloudinary.js";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/config/roles.js";
import { Coupon } from "../src/models/Coupon.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";

/*
 * Fills the shop with the demo catalogue, coupons and the read-only demo admin.
 *
 *   npm run seed                    local database
 *   npm run seed -- --remote        any other database; needed so it can't happen by accident
 *   npm run seed -- --upload        copies the photos to your Cloudinary account first
 *   npm run seed -- --hide-others   also hides products that aren't in the catalogue
 *
 * Running it again updates the same products. It never touches customers or orders.
 */
interface Item {
  name: string; price: number; stock: number; category: string; tags: string[]; description: string;
  image: string; photographer: string; source: string;
}

const flags = new Set(process.argv.slice(2));
const host = new URL(env.MONGODB_URI.split(",")[0]!).hostname;
if (!["localhost", "127.0.0.1"].includes(host) && !flags.has("--remote")) {
  console.error(`This would write to ${host}. Add --remote if that's what you want.`);
  process.exit(1);
}

const { products } = JSON.parse(readFileSync(new URL("./catalogue.json", import.meta.url), "utf8")) as { products: Item[] };
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Waits and tries again when the photo site asks us to slow down. */
const download = async (name: string, url: string, triesLeft = 8): Promise<Response> => {
  const response = await fetch(url, { headers: { "User-Agent": "shopcart-seed/1.0" } });
  if (response.ok) return response;
  if (response.status !== 429 || !triesLeft) throw new Error(`Photo for ${name} replied ${response.status}`);
  await setTimeout((Number(response.headers.get("retry-after")) || 5) * 1000);
  return download(name, url, triesLeft - 1);
};

const photo = async ({ name, image }: Item) => {
  if (!flags.has("--upload")) return image;
  const uploadedBefore = stored.get(name);
  if (uploadedBefore?.includes("res.cloudinary.com")) return uploadedBefore;
  const response = await download(name, image);
  const data = Buffer.from(await response.arrayBuffer()).toString("base64");
  const uploaded = await cloudinary.uploader.upload(`data:image/jpeg;base64,${data}`, {
    folder: "shopcart-catalogue", public_id: slug(name), overwrite: false,
  });
  return uploaded.secure_url;
};

await mongoose.connect(env.MONGODB_URI);
const stored = new Map((await Product.find({ createdBy: "seed" }).select("name images").lean()).map((p) => [p.name, p.images[0]]));

// Every photo is ready before the database is changed, so a failed upload changes nothing in the shop
const photos: string[] = [];
for (let i = 0; i < products.length; i += 4) photos.push(...(await Promise.all(products.slice(i, i + 4).map(photo))));

const now = Date.now();
for (const [i, item] of products.entries()) {
  const { name, price, stock, category, tags, description } = item;
  await Product.updateOne(
    { name, createdBy: "seed" },
    {
      $set: { price, category, tags, description, images: [photos[i]], isDeleted: false },
      // Stock is only set the first time, so running this again doesn't undo sales
      $setOnInsert: { stock, reviews: [], ratingAvg: 0, ratingCount: 0, createdAt: new Date(now - i * 60_000) },
    },
    { upsert: true, timestamps: false },
  );
}
if (flags.has("--hide-others")) {
  const { modifiedCount } = await Product.updateMany({ createdBy: { $ne: "seed" }, isDeleted: false }, { $set: { isDeleted: true } });
  console.log(`Hid ${modifiedCount} other products`);
}

for (const coupon of [
  { code: "WELCOME10", type: "percent", value: 10, minCartValue: 0 },
  { code: "TAKE15", type: "fixed", value: 15, minCartValue: 100 },
] as const) {
  await Coupon.updateOne({ code: coupon.code }, { $setOnInsert: { ...coupon, createdBy: "seed" } }, { upsert: true });
}

// The password is public: this account can only look, and customer details are hidden from it.
await User.updateOne(
  { username: "demo" },
  { $set: { password: await bcrypt.hash("demo-admin", 10), roles: { User: ROLES.User, Demo: ROLES.Demo }, active: true } },
  { upsert: true },
);

console.log(`Seeded ${products.length} products, 2 coupons and the demo admin on ${host}`);
await mongoose.disconnect();
