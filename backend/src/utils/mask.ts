/* Hides customer details from the public demo admin. */

const hide = (value: string) => `${value.slice(0, 1)}•••`;

export const maskUser = <T extends { username: string; email?: string | null; fullName?: string | null }>(user: T): T => ({
  ...user,
  username: hide(user.username),
  ...(user.email && { email: "hidden@example.com" }),
  ...(user.fullName && { fullName: hide(user.fullName) }),
});

/** Keeps items, totals and status, and drops everything that identifies the customer or the payment. */
export const maskOrder = <T extends { user: string }>(order: T) => {
  const { shippingAddress: _a, transactionId: _t, stripePaymentIntentId: _s, razorpayOrderId: _r, adminNote: _n, invoiceKey: _i, ...rest } = order as T & Record<string, unknown>;
  return { ...rest, user: hide(order.user) };
};
