import { Router } from "express";
import { cancelOrder, getMyOrders, getOrderById } from "../controllers/order.controller.js";
import { requireAuth } from "../middleware/verifyJWT.js";

// Orders are created by the payment routes, never directly.
export const orderRoutes = Router();
orderRoutes.use(requireAuth);
orderRoutes.get("/me", getMyOrders);
orderRoutes.get("/:id", getOrderById);
orderRoutes.patch("/:id/cancel", cancelOrder);
