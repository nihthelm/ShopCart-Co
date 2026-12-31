import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Confirm, Failed, PageTitle, Pagination, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { date } from "../../lib/format";
import type { Account, AccountPage } from "../../lib/types";
import Table from "./Table";

const UserManagement = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState({ search: "", page: 1 });
  const [disabling, setDisabling] = useState<Account | null>(null);
  const users = useQuery({ queryKey: ["admin", "users", filter], queryFn: async () => (await api.get<AccountPage>("/admin/users", { params: { ...filter, limit: 20 } })).data, placeholderData: (p) => p });
  const toggle = useMutation({
    mutationFn: (a: Account) => api.patch(`/admin/users/${a._id}/${a.active ? "disable" : "enable"}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
    onError: (e) => toast(errorMessage(e), "error"),
    onSettled: () => setDisabling(null),
  });
  return (
    <>
      <PageTitle title="Users">{isAdmin && <input type="search" aria-label="Search users" placeholder="Search name or email" value={filter.search} onChange={(e) => setFilter({ search: e.target.value, page: 1 })} className="h-10 rounded-md border border-ink/25 bg-white px-3 text-sm" />}</PageTitle>
      {users.isPending ? <Skeleton className="h-96" /> : users.isError ? <Failed message={errorMessage(users.error)} retry={() => void users.refetch()} /> : !users.data.users.length ? <p className="text-muted">No users match.</p> : (
        <>
          <Table label="Users" head={["User", "Email", "Joined", "Status", ""]}>
            {users.data.users.map((a) => (
              <tr key={a._id}>
                <td><span className="font-medium">{a.username}</span> {a.roles?.Admin && <Badge>Admin</Badge>}</td>
                <td className="text-muted">{a.email || "None"}</td>
                <td className="text-muted">{date(a.createdAt)}</td>
                <td><Badge tone={a.active ? "good" : "bad"}>{a.active ? "Active" : "Disabled"}</Badge></td>
                <td className="text-right">{isAdmin && a.username !== user?.username && <button disabled={toggle.isPending} onClick={() => (a.active ? setDisabling(a) : toggle.mutate(a))} className={`p-1 underline ${a.active ? "text-danger" : ""}`}>{a.active ? "Disable" : "Enable"}</button>}</td>
              </tr>
            ))}
          </Table>
          <Pagination page={filter.page} totalPages={users.data.totalPages} onChange={(page) => setFilter({ ...filter, page })} />
        </>
      )}
      {disabling && <Confirm title={`Disable ${disabling.username}?`} action="Disable" loading={toggle.isPending} onConfirm={() => toggle.mutate(disabling)} onClose={() => setDisabling(null)}>They're signed out everywhere and can't sign in until you enable them again.</Confirm>}
    </>
  );
};

export default UserManagement;
