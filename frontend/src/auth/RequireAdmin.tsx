import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const RequireAdmin = () => (useAuth().seesAdmin ? <Outlet /> : <Navigate to="/" replace />);

export default RequireAdmin;
