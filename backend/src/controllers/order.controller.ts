import { z } from "zod";
import { canTransition, Order, ORDER_STATUSES, type OrderDoc, type OrderStatus } from "../models/Order.js";
import { invoiceNumber, invoices } from "../services/invoices.js";
import { refundOrder, releaseOrder } from "../services/orders.js";
import { isDemo } from "../middleware/verifyJWT.js";
import { AppError } from "../utils/apiError.js";
import { maskOrder } from "../utils/mask.js";
import { escapeRegex, idParams, paging, route } from "../utils/route.js";

const filters = paging.extend({ status: z.preprocess((v) => v || undefined, z.enum(ORDER_STATUSES).optional()) });

const list = async (query: Record<string, unknown>, { page, limit }: { page: number; limit: number }) => {
  const [orders, total] = await Promise.all([
    Order.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Order.countDocuments(query),
  ]);
  return { orders, total, page, totalPages: Math.ceil(total / limit) };
};

/** Moves an order to a new status, returning money and stock where that applies. */
const changeStatus = async (order: OrderDoc, to: OrderStatus, adminNote?: string) => {
  if (!canTransition(order.status, to)) throw new AppError(400, `Invalid transition: ${order.status} → ${to}`);

  if (order.status === "pending" && to === "cancelled") {
    if (!(await releaseOrder(order))) throw new AppError(409, "This order has just changed. Please reload and try again.");
  } else if ((to === "cancelled" || to === "refunded") && order.paymentStatus !== "unpaid") {
    await refundOrder(order, to);
  } else {
    if (order.paymentStatus !== "paid" && to !== "cancelled") throw new AppError(400, "This order hasn't been paid");
    // Matching on the old status means two admins can't both move the same order
    const { modifiedCount } = await Order.updateOne({ _id: order._id, status: order.status }, { $set: { status: to } });
    if (!modifiedCount) throw new AppError(409, "This order has just changed. Please reload and try again.");
  }
  return Order.findByIdAndUpdate(order._id, adminNote ? { $set: { adminNote } } : {}, { returnDocument: "after" });
};

export const getMyOrders = route({ query: filters }, ({ user, query }) =>
  list({ user: user.username, ...(query.status && { status: query.status }) }, query));

const ownOrder = async (id: string, username: string) => {
  const order = await Order.findOne({ _id: id, user: username });
  if (!order) throw new AppError(404, "Order not found");
  return order;
};

export const getOrderById = route({ params: idParams }, ({ params, user }) => ownOrder(params.id, user.username));

export const getInvoice = route({ params: idParams }, async ({ params, user }) => {
  const order = await ownOrder(params.id, user.username);
  if (!order.invoiceKey || !invoices.enabled) throw new AppError(404, "The invoice isn't ready yet");
  return { url: await invoices.link(order.invoiceKey, `${invoiceNumber(order)}.pdf`) };
});

export const cancelOrder = route({ params: idParams }, async ({ params, user }) =>
  changeStatus(await ownOrder(params.id, user.username), "cancelled"));

/* ── Admin ── */

export const getAllOrders = route({ query: filters.extend({ search: z.string().trim().max(100).optional() }) }, async ({ query, user }) => {
  const result = await list({
    ...(query.status && { status: query.status }),
    // The demo can't search by name, since matches would reveal who exists
    ...(query.search && !isDemo(user) && { user: { $regex: escapeRegex(query.search), $options: "i" } }),
  }, query);
  return isDemo(user) ? { ...result, orders: result.orders.map((order) => maskOrder(order.toObject())) } : result;
});

export const updateOrderStatus = route(
  { params: idParams, body: z.object({ status: z.enum(ORDER_STATUSES), adminNote: z.string().trim().max(500).optional() }) },
  async ({ params, body }) => {
    const order = await Order.findById(params.id);
    if (!order) throw new AppError(404, "Order not found");
    return changeStatus(order, body.status, body.adminNote);
  },
);
