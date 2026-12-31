import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import RequireAdmin from "../auth/RequireAdmin";
import RequireAuth from "../auth/RequireAuth";
import NotFound from "../components/common/NotFound";
import { Skeleton } from "../components/common/ui";
import AdminLayout from "../components/layout/AdminLayout";
import Layout from "../components/layout/Layout";
import Home from "../features/home/Home";

// Everything after the home page is downloaded when it's first opened.
const ProductList = lazy(() => import("../features/products/ProductList"));
const ProductDetail = lazy(() => import("../features/products/ProductDetail"));
const CartPage = lazy(() => import("../features/cart/CartPage"));
const Checkout = lazy(() => import("../features/checkout/Checkout"));
const OrderHistory = lazy(() => import("../features/orders/OrderHistory"));
const OrderDetail = lazy(() => import("../features/orders/OrderDetail"));
const Profile = lazy(() => import("../features/user/Profile"));
const Wishlist = lazy(() => import("../features/user/Wishlist"));
const Login = lazy(() => import("../auth/Login"));
const Register = lazy(() => import("../auth/Register"));
const ForgotPassword = lazy(() => import("../auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../auth/ResetPassword"));
const AdminDashboard = lazy(() => import("../features/admin/AdminDashboard"));
const AdminReports = lazy(() => import("../features/admin/AdminReports"));
const AdminProducts = lazy(() => import("../features/admin/AdminProducts"));
const AdminOrders = lazy(() => import("../features/admin/AdminOrders"));
const AdminCoupons = lazy(() => import("../features/admin/AdminCoupons"));
const UserManagement = lazy(() => import("../features/admin/UserManagement"));

const AppRoutes = () => (
  <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-24"><Skeleton className="h-72" /></div>}>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<ProductList />} />
        <Route path="products/:id" element={<ProductDetail />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password/:token" element={<ResetPassword />} />

        <Route element={<RequireAuth />}>
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders" element={<OrderHistory />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="profile" element={<Profile />} />
          <Route path="wishlist" element={<Wishlist />} />

          <Route path="admin" element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="coupons" element={<AdminCoupons />} />
              <Route path="users" element={<UserManagement />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  </Suspense>
);

export default AppRoutes;
