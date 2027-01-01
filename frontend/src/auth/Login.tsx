import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button, FormError, Input, PasswordInput } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";
import { errorMessage } from "../lib/api";
import AuthCard from "./AuthCard";

/** Public on purpose: this account can look at the admin pages but can't change anything. */
const DEMO = { username: "demo", password: "demo-admin" };

const Login = () => {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string; username?: string } | null;
  const [busy, setBusy] = useState<"form" | "demo">();
  const [error, setError] = useState("");

  const signIn = async (kind: "form" | "demo", username: string, password: string, to: string) => {
    setBusy(kind);
    setError("");
    try {
      await login(username, password);
      navigate(to, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(undefined);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void signIn("form", String(form.get("username")), String(form.get("password")), state?.from ?? "/");
  };

  if (user && !busy) return <Navigate to={state?.from ?? "/"} replace />;
  return (
    <AuthCard title="Sign in" footer={<>New here? <Link to="/register" state={state}>Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        <FormError>{error}</FormError>
        <Input label="Username or email" name="username" defaultValue={state?.username} required autoComplete="username" autoCapitalize="none" />
        <PasswordInput label="Password" name="password" required autoComplete="current-password" />
        <Button type="submit" className="w-full" loading={busy === "form"} disabled={Boolean(busy)}>Sign in</Button>
        <p className="text-center text-sm"><Link to="/forgot-password" className="text-muted underline hover:text-ink">Forgot your password?</Link></p>
      </form>
      <div className="border-t border-line pt-5">
        <Button variant="outline" className="w-full" loading={busy === "demo"} disabled={Boolean(busy)} onClick={() => void signIn("demo", DEMO.username, DEMO.password, "/admin")}>Look around the admin dashboard</Button>
        <p className="mt-2 text-center text-sm text-muted">Read-only demo, no account needed.</p>
      </div>
    </AuthCard>
  );
};

export default Login;
