import bcrypt from "bcrypt";
import { z } from "zod";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { endAllSessions, startSession } from "../services/sessions.js";
import { AppError } from "../utils/apiError.js";
import { objectId, route } from "../utils/route.js";
import { newPassword } from "./auth.controller.js";

const findUser = async (username: string) => {
  const user = await User.findOne({ username });
  if (!user) throw new AppError(404, "User not found");
  return user;
};
const wishlistItem = { path: "wishlist", select: "name price images ratingAvg stock isDeleted", match: { isDeleted: false } };

export const getProfile = route({}, async ({ user }) => {
  const profile = await User.findOne({ username: user.username })
    .select("username email fullName roles active addresses wishlist createdAt").populate(wishlistItem);
  if (!profile) throw new AppError(404, "User not found");
  return profile;
});

export const updateProfile = route(
  {
    body: z.object({
      fullName: z.string().trim().max(100).optional(),
      email: z.union([z.literal(""), z.string().trim().toLowerCase().pipe(z.email())]).optional(),
      currentPassword: z.string().optional(),
      newPassword: z.union([z.literal(""), newPassword]).optional(),
    }),
  },
  async ({ user: { username }, body, req, res }) => {
    const user = await findUser(username);
    if (body.fullName !== undefined) user.fullName = body.fullName;
    if (body.email) user.email = body.email;
    if (body.newPassword) {
      if (!body.currentPassword) throw new AppError(400, "Current password required");
      if (!(await bcrypt.compare(body.currentPassword, user.password))) throw new AppError(400, "Current password is incorrect");
      user.password = await bcrypt.hash(body.newPassword, 10);
    }
    await user.save();
    if (body.newPassword) {
      // Signs out every other device and keeps this one
      await endAllSessions(user._id);
      await startSession(req, res, user);
    }
    return { message: "Profile updated" };
  },
);

/* ── Addresses ── */

const line = z.string().trim().min(1, "Required").max(200);
const address = z.object({
  label: z.string().trim().max(40).optional(),
  street: line, city: line, state: line, zip: line,
  country: z.string().trim().max(60).optional(),
  isDefault: z.boolean().optional(),
});
const addressParams = z.object({ addressId: objectId });

export const getAddresses = route({}, async ({ user }) => (await findUser(user.username)).addresses);

export const addAddress = route({ body: address }, async ({ user: { username }, body, res }) => {
  const user = await findUser(username);
  if (user.addresses.length >= 20) throw new AppError(400, "You can save up to 20 addresses");
  if (body.isDefault) user.addresses.forEach((a) => { a.isDefault = false; });
  user.addresses.push(body);
  await user.save();
  res.status(201);
  return user.addresses;
});

export const updateAddress = route({ params: addressParams, body: address.partial() }, async ({ user: { username }, params, body }) => {
  const user = await findUser(username);
  const saved = user.addresses.id(params.addressId);
  if (!saved) throw new AppError(404, "Address not found");
  if (body.isDefault) user.addresses.forEach((a) => { a.isDefault = false; });
  saved.set(body);
  await user.save();
  return user.addresses;
});

export const deleteAddress = route({ params: addressParams }, async ({ user: { username }, params }) => {
  const user = await findUser(username);
  const saved = user.addresses.id(params.addressId);
  if (!saved) throw new AppError(404, "Address not found");
  saved.deleteOne();
  await user.save();
  return { message: "Address removed" };
});

/* ── Wishlist ── */

export const getWishlist = route({}, async ({ user }) =>
  (await User.findOne({ username: user.username }).select("wishlist").populate(wishlistItem))?.wishlist ?? []);

export const toggleWishlist = route({ params: z.object({ productId: objectId }) }, async ({ user: { username }, params: { productId } }) => {
  const removed = await User.findOneAndUpdate(
    { username, wishlist: productId }, { $pull: { wishlist: productId } }, { returnDocument: "after" },
  );
  if (removed) return { action: "removed", wishlist: removed.wishlist };
  if (!(await Product.exists({ _id: productId, isDeleted: false }))) throw new AppError(404, "Product not found");
  const added = await User.findOneAndUpdate({ username }, { $addToSet: { wishlist: productId } }, { returnDocument: "after" });
  return { action: "added", wishlist: added?.wishlist ?? [] };
});
