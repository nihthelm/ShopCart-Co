import { Router } from "express";
import { ROLES } from "../config/roles.js";
import * as admin from "../controllers/admin.controller.js";
import * as coupons from "../controllers/coupon.controller.js";
import { getAllOrders, updateOrderStatus } from "../controllers/order.controller.js";
import { deleteReview } from "../controllers/review.controller.js";
import { requireAuth, requireRole } from "../middleware/verifyJWT.js";

export const adminRoutes = Router();
adminRoutes.use(requireAuth, requireRole(ROLES.Admin, ROLES.Demo));

adminRoutes.get("/users", admin.getAllUsers);
adminRoutes.patch("/users/:id/disable", admin.disableUser);
adminRoutes.patch("/users/:id/enable", admin.enableUser);
adminRoutes.get("/stats", admin.getAdminStats);
adminRoutes.get("/analytics", admin.getAnalytics);
adminRoutes.get("/reports", admin.getReports);

adminRoutes.get("/orders", getAllOrders);
adminRoutes.patch("/orders/:id/status", updateOrderStatus);
adminRoutes.delete("/products/:id/reviews/:reviewId", deleteReview);

adminRoutes.get("/coupons", coupons.getCoupons);
adminRoutes.post("/coupons", coupons.createCoupon);
adminRoutes.put("/coupons/:id", coupons.updateCoupon);
adminRoutes.delete("/coupons/:id", coupons.deleteCoupon);
