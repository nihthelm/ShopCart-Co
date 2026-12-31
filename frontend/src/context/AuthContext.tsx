import { useQueryClient } from "@tanstack/react-query";
import { jwtDecode } from "jwt-decode";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, onAccessTokenChange, refreshAccessToken, setAccessToken } from "../lib/api";
import { takeGuestCart } from "../lib/guestCart";

const ADMIN = 5150;
const DEMO = 3001;

interface User { username: string; roles: number[] }
interface Auth {
  user: User | null;
  /** True until the first check for an existing session finishes. */
  checking: boolean;
  /** Can open the admin pages. */
  seesAdmin: boolean;
  /** Can change things there. The demo account can't. */
  isAdmin: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    onAccessTokenChange((token) => setUser(token ? jwtDecode<{ UserInfo: User }>(token).UserInfo : null));
    refreshAccessToken().catch(() => { /* not signed in */ }).finally(() => setChecking(false));
  }, []);

  const value = useMemo<Auth>(() => ({
    user,
    checking,
    seesAdmin: Boolean(user?.roles.some((role) => role === ADMIN || role === DEMO)),
    isAdmin: Boolean(user?.roles.includes(ADMIN)),
    async login(username, password) {
      const { data } = await api.post<{ accessToken: string }>("/auth/login", { user: username, pwd: password });
      setAccessToken(data.accessToken);
      const items = takeGuestCart();
      if (items.length) await api.post("/cart/merge", { items }).catch(() => { /* the saved cart still loads */ });
      await queryClient.invalidateQueries();
    },
    async logout() {
      await api.post("/auth/logout").catch(() => { /* the token is dropped either way */ });
      setAccessToken(null);
      queryClient.clear();
    },
  }), [user, checking, queryClient]);

  return <AuthContext value={value}>{children}</AuthContext>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const auth = use(AuthContext);
  if (!auth) throw new Error("useAuth needs AuthProvider");
  return auth;
};
