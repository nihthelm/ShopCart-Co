import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, FormError, Input, PasswordInput } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";
import { api, errorMessage } from "../lib/api";
import AuthCard from "./AuthCard";

const Register = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
  const create = useMutation({
    mutationFn: async (form: { user: string; email: string; pwd: string }) => {
      await api.post("/auth/register", form);
      await login(form.user, form.pwd);
    },
    onSuccess: () => navigate(state?.from ?? "/", { replace: true }),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    create.mutate({ user: String(form.get("username")).trim(), email: String(form.get("email")), pwd: String(form.get("password")) });
  };
  return (
    <AuthCard title="Create an account" footer={<>Already have one? <Link to="/login" state={state}>Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        <FormError>{create.isError && errorMessage(create.error)}</FormError>
        <Input label="Username" name="username" required minLength={3} maxLength={30} pattern="[\w.\-]+" title="Letters, numbers, dots, dashes and underscores" autoComplete="username" autoCapitalize="none" />
        <Input label="Email" name="email" type="email" required autoComplete="email" hint="Only used to reset your password and send order updates." />
        <PasswordInput label="Password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters." />
        <Button type="submit" className="w-full" loading={create.isPending}>Create account</Button>
      </form>
    </AuthCard>
  );
};

export default Register;
