import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const pages = [["/admin", "Dashboard"], ["/admin/reports", "Reports"], ["/admin/products", "Products"], ["/admin/orders", "Orders"], ["/admin/coupons", "Coupons"], ["/admin/users", "Users"]] as const;

const AdminLayout = () => {
  const { isAdmin } = useAuth();
  return (
    <>
      {!isAdmin && <p className="mb-6 rounded-md bg-accent-soft px-4 py-3 text-sm text-accent-dark">You're looking around as a demo admin. Customer details are hidden and nothing can be changed.</p>}
      <nav aria-label="Admin" className="-mx-4 mb-10 flex gap-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {pages.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `-mb-px shrink-0 border-b-2 py-3 text-sm ${isActive ? "border-ink font-semibold" : "border-transparent text-muted hover:text-ink"}`}>{label}</NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
};

export default AdminLayout;
