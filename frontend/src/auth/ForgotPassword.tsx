import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, FormError, Input } from "../components/common/ui";
import { api, errorMessage } from "../lib/api";
import AuthCard from "./AuthCard";

const ForgotPassword = () => {
  const send = useMutation({ mutationFn: (email: string) => api.post("/auth/forgot-password", { email }) });
  if (send.isSuccess) return <AuthCard title="Check your email" intro="If that address has an account, a reset link is on its way. It works for 1 hour." footer={<Link to="/login">Back to sign in</Link>}>{null}</AuthCard>;
  return (
    <AuthCard title="Reset your password" intro="We'll email you a link to choose a new one." footer={<Link to="/login">Back to sign in</Link>}>
      <form onSubmit={(e) => { e.preventDefault(); send.mutate(String(new FormData(e.currentTarget).get("email"))); }} className="space-y-5">
        <FormError>{send.isError && errorMessage(send.error)}</FormError>
        <Input label="Email" name="email" type="email" required autoComplete="email" />
        <Button type="submit" className="w-full" loading={send.isPending}>Send reset link</Button>
      </form>
    </AuthCard>
  );
};

export default ForgotPassword;
