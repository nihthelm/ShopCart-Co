import { createContext, useState, ReactNode } from "react";
import { jwtDecode } from "jwt-decode";

type AuthState = {
  user?: string;
  roles?: number[];
  accessToken?: string;
};

/** Reads the user's name and roles from the token, after login and after a reload. */
export const authFromToken = (accessToken: string): AuthState => {
  const { UserInfo } = jwtDecode<{ UserInfo: { username: string; roles: number[] } }>(accessToken);
  return { user: UserInfo.username, roles: UserInfo.roles, accessToken };
};

type AuthContextType = {
  auth: AuthState;
  setAuth: React.Dispatch<React.SetStateAction<AuthState>>;
};

const AuthContext = createContext<AuthContextType>({
  auth: {},
  setAuth: () => {},
});

type Props = {
  children: ReactNode;
};

export const AuthProvider = ({ children }: Props) => {
  const [auth, setAuth] = useState<AuthState>({});

  return (
    <AuthContext.Provider value={{ auth, setAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
