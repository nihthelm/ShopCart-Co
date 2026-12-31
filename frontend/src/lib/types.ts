export interface Review { _id: string; username: string; rating: number; comment?: string; createdAt: string }

export interface Product {
  _id: string;
  name: string;
  price: number;
  description?: string;
  images: string[];
  stock: number;
  category?: string;
  tags: string[];
  ratingAvg: number;
  ratingCount: number;
  reviews?: Review[];
}

export interface ProductPage { products: Product[]; totalPages: number; currentPage: number; total: number }
export interface Category { name: string; count: number; image?: string }

export interface Address {
  _id: string; label: string; street: string; city: string; state: string; zip: string; country: string; isDefault: boolean;
}

export interface Profile {
  username: string; email?: string; fullName?: string; addresses: Address[]; wishlist: Product[]; createdAt: string;
}

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Breakdown { subtotal: number; couponDiscount: number; tax: number; shipping: number; totalAmount: number }

export interface Order extends Breakdown {
  _id: string;
  user: string;
  items: { productId: string; name: string; price: number; qty: number; image?: string }[];
  /** Missing on a few orders from before statuses existed. */
  status?: OrderStatus;
  paymentStatus?: "unpaid" | "paid" | "refunding" | "refunded";
  paymentMethod?: "card" | "razorpay";
  shippingAddress?: Omit<Address, "_id" | "isDefault">;
  couponCode?: string;
  chargeCurrency?: string;
  chargeAmount?: number;
  exchangeRate?: number;
  /** Set once the invoice can be downloaded. */
  invoiceKey?: string;
  createdAt: string;
}
export interface OrderPage { orders: Order[]; total: number; page: number; totalPages: number }

export interface Quote {
  lines: { productId: string; name: string; price: number; qty: number; image?: string }[];
  breakdown: Breakdown;
  couponCode?: string;
  razorpay: { currency: string; rate: number; amount: number };
}

export interface Coupon {
  _id: string; code: string; type: "percent" | "fixed"; value: number; minCartValue: number;
  maxUses: number | null; usedCount: number; expiresAt: string | null; isActive: boolean;
}
export interface Account { _id: string; username: string; email?: string; fullName?: string; roles: { Admin?: number }; active: boolean; createdAt: string }
export interface AccountPage { users: Account[]; total: number; page: number; totalPages: number }

export interface Analytics {
  dailyRevenue: { _id: string; revenue: number; orders: number }[];
  topProducts: { _id: string; name: string; revenue: number; unitsSold: number }[];
  statusBreakdown: { _id: OrderStatus; count: number }[];
  lowStock: { _id: string; name: string; stock: number }[];
}
export interface Stats { totalUsers: number; totalProducts: number; totalOrders: number; totalRevenue: number }

export type SalesReports = { enabled: false } | {
  enabled: true;
  monthly: { month: string; revenue: number; orders: number; newCustomers: number; growthPercent: number | null }[];
  customers: { customers: number; repeatCustomers: number; repeatRatePercent: number; averageSpend: number };
  coupons: { code: string | null; orders: number; revenue: number; discount: number; averageOrder: number; sharePercent: number }[];
};
