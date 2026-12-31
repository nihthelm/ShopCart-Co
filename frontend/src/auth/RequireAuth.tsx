import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Skeleton } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";

/** Sends visitors to sign in, then back to the page they wanted. */
const RequireAuth = () => {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <Skeleton className="h-72" />;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
};

export default RequireAuth;
