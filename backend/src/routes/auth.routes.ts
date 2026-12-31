import { Router } from "express";
import { login, logout, refresh, register } from "../controllers/auth.controller.js";
import { forgotPassword, resetPassword } from "../controllers/password.controller.js";
import { loginLimiter, passwordLimiter, refreshLimiter, registerLimiter } from "../middleware/rateLimiter.js";

export const authRoutes = Router();
authRoutes.post("/login", loginLimiter, login);
authRoutes.post("/register", registerLimiter, register);
authRoutes.get("/refresh", refreshLimiter, refresh);
authRoutes.post("/logout", logout);
authRoutes.post("/forgot-password", passwordLimiter, forgotPassword);
authRoutes.post("/reset-password/:token", passwordLimiter, resetPassword);
