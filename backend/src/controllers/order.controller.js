const Order = require("../models/Order");

// GET /orders/me
const getMyOrders = async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const query = { user: req.user };
  if (status) query.status = status;

  const orders = await Order.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .exec();

  const total = await Order.countDocuments(query);
  res.json({ orders, total, page: Number(page), totalPages: Math.ceil(total / limit) });
};

// GET /orders/:id
const getOrderById = async (req, res) => {
  const order = await Order.findById(req.params.id).exec();
  if (!order) return res.status(404).json({ message: "Order not found" });
  if (order.user !== req.user) return res.status(403).json({ message: "Forbidden" });
  res.json(order);
};

// PATCH /orders/:id/cancel  (user self-cancel)
const cancelOrder = async (req, res) => {
  const order = await Order.findById(req.params.id).exec();
  if (!order) return res.status(404).json({ message: "Order not found" });
  if (order.user !== req.user) return res.status(403).json({ message: "Forbidden" });
  if (!order.canTransitionTo("cancelled")) {
    return res.status(400).json({ message: `Cannot cancel an order in '${order.status}' status` });
  }
  order.status = "cancelled";
  await order.save();
  res.json(order);
};

// PATCH /admin/orders/:id/status  (admin)
const updateOrderStatus = async (req, res) => {
  const { status, adminNote } = req.body;
  const order = await Order.findById(req.params.id).exec();
  if (!order) return res.status(404).json({ message: "Order not found" });
  if (!order.canTransitionTo(status)) {
    return res.status(400).json({
      message: `Invalid transition: ${order.status} → ${status}`,
    });
  }
  order.status = status;
  if (adminNote) order.adminNote = adminNote;
  if (status === "refunded") order.paymentStatus = "refunded";
  await order.save();
  res.json(order);
};

// GET /admin/orders
const getAllOrders = async (req, res) => {
  const { status, page = 1, limit = 20, search } = req.query;
  const query = {};
  if (status) query.status = status;
  if (search) query.user = { $regex: search, $options: "i" };

  const [orders, total] = await Promise.all([
    Order.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit)),
    Order.countDocuments(query),
  ]);

  res.json({ orders, total, page: Number(page), totalPages: Math.ceil(total / limit) });
};

module.exports = {
  getMyOrders,
  getOrderById,
  cancelOrder,
  updateOrderStatus,
  getAllOrders,
};
