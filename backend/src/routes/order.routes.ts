import { Router } from "express";
import { cancelOrder, getInvoice, getMyOrders, getOrderById } from "../controllers/order.controller.js";
import { requireAuth } from "../middleware/verifyJWT.js";

// Orders are created by the payment routes, never directly.
export const orderRoutes = Router();
orderRoutes.use(requireAuth);
orderRoutes.get("/me", getMyOrders);
orderRoutes.get("/:id", getOrderById);
orderRoutes.get("/:id/invoice", getInvoice);
orderRoutes.patch("/:id/cancel", cancelOrder);
