import { Router } from "express";
import { ROLES } from "../config/roles.js";
import { createProduct, deleteProduct, getCategories, getProductById, getProducts, updateProduct } from "../controllers/product.controller.js";
import { addReview } from "../controllers/review.controller.js";
import { uploadImages } from "../middleware/upload.js";
import { requireAuth, requireRole } from "../middleware/verifyJWT.js";

export const productRoutes = Router();
const adminOnly = [requireAuth, requireRole(ROLES.Admin)];

productRoutes.get("/", getProducts);
productRoutes.get("/categories", getCategories);
productRoutes.get("/:id", getProductById);
productRoutes.post("/:id/reviews", requireAuth, addReview);

productRoutes.post("/admin", adminOnly, uploadImages, createProduct);
productRoutes.put("/admin/:id", adminOnly, uploadImages, updateProduct);
productRoutes.delete("/admin/:id", adminOnly, deleteProduct);
