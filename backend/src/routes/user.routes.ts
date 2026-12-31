import { Router } from "express";
import * as users from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/verifyJWT.js";

export const userRoutes = Router();
userRoutes.use(requireAuth);
userRoutes.get("/me", users.getProfile);
userRoutes.put("/me", users.updateProfile);

userRoutes.get("/me/addresses", users.getAddresses);
userRoutes.post("/me/addresses", users.addAddress);
userRoutes.put("/me/addresses/:addressId", users.updateAddress);
userRoutes.delete("/me/addresses/:addressId", users.deleteAddress);

userRoutes.get("/me/wishlist", users.getWishlist);
userRoutes.post("/me/wishlist/:productId", users.toggleWishlist);
