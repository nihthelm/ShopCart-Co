const express = require("express");
const router = express.Router();
const {
  getMyOrders, getOrderById, cancelOrder,
} = require("../controllers/order.controller");
const verifyJWT = require("../middleware/verifyJWT");

router.use(verifyJWT);

// Orders are created by the payment routes, never directly.
router.get("/me", getMyOrders);
router.get("/:id", getOrderById);
router.patch("/:id/cancel", cancelOrder);

module.exports = router;
