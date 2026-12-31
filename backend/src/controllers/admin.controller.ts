import { z } from "zod";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { endAllSessions } from "../services/sessions.js";
import { AppError } from "../utils/apiError.js";
import { idParams, route } from "../utils/route.js";

export const getAllUsers = route({}, () =>
  User.find().select("username email fullName roles active createdAt").sort({ createdAt: -1 }));

export const disableUser = route({ params: idParams }, async ({ params, user }) => {
  const account = await User.findOneAndUpdate({ _id: params.id, username: { $ne: user.username } }, { $set: { active: false } });
  if (!account) throw new AppError(404, "User not found, or it's your own account");
  await endAllSessions(account._id);
  return { message: "User disabled" };
});

export const enableUser = route({ params: idParams }, async ({ params }) => {
  if (!(await User.findByIdAndUpdate(params.id, { $set: { active: true } }))) throw new AppError(404, "User not found");
  return { message: "User enabled" };
});

export const getAdminStats = route({}, async () => {
  const [totalUsers, totalProducts, totalOrders, revenue] = await Promise.all([
    User.countDocuments(),
    Product.countDocuments({ isDeleted: false }),
    Order.countDocuments(),
    Order.aggregate<{ total: number }>([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),
  ]);
  return { totalUsers, totalProducts, totalOrders, totalRevenue: revenue[0]?.total ?? 0 };
});

export const getAnalytics = route({ query: z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }) }, async ({ query }) => {
  const since = new Date(Date.now() - query.days * 24 * 60 * 60 * 1000);
  const paidSince = { $match: { paymentStatus: "paid", createdAt: { $gte: since } } };

  const [dailyRevenue, topProducts, statusBreakdown, lowStock] = await Promise.all([
    Order.aggregate([
      paidSince,
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          revenue: { $sum: "$totalAmount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      paidSince,
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          revenue: { $sum: { $multiply: ["$items.price", "$items.qty"] } },
          unitsSold: { $sum: "$items.qty" },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    // Orders from before statuses existed have none, so they're left out
    Order.aggregate([{ $match: { status: { $type: "string" } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Product.find({ stock: { $lte: 10 }, isDeleted: false }).select("name stock").sort({ stock: 1 }).limit(10),
  ]);
  return { dailyRevenue, topProducts, statusBreakdown, lowStock };
});
