import { Router } from "express";
import { addToCart, clearCart, getCart, removeFromCart, updateCartItem } from "../controllers/cart.controller.js";
import { requireAuth } from "../middleware/verifyJWT.js";

export const cartRoutes = Router();
cartRoutes.use(requireAuth);
cartRoutes.get("/", getCart);
cartRoutes.post("/", addToCart);
cartRoutes.put("/", updateCartItem);
cartRoutes.delete("/:productId", removeFromCart);
cartRoutes.delete("/", clearCart);
