import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, FormError, PasswordInput } from "../components/common/ui";
import { useToast } from "../context/ToastContext";
import { api, errorMessage } from "../lib/api";
import AuthCard from "./AuthCard";

const ResetPassword = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const reset = useMutation({
    mutationFn: (password: string) => api.post(`/auth/reset-password/${token}`, { password }),
    onSuccess: () => { toast("Password changed. You can sign in now.", "success"); navigate("/login", { replace: true }); },
  });
  return (
    <AuthCard title="Choose a new password" intro="This signs you out on every device." footer={<Link to="/forgot-password">Get a new link</Link>}>
      <form onSubmit={(e) => { e.preventDefault(); reset.mutate(String(new FormData(e.currentTarget).get("password"))); }} className="space-y-5">
        <FormError>{reset.isError && errorMessage(reset.error)}</FormError>
        <PasswordInput label="New password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters." />
        <Button type="submit" className="w-full" loading={reset.isPending}>Change password</Button>
      </form>
    </AuthCard>
  );
};

export default ResetPassword;
