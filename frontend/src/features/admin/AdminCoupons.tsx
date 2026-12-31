import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Badge, Button, Confirm, Dialog, Empty, Failed, FormError, Input, PageTitle, Select, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { date, money } from "../../lib/format";
import type { Coupon } from "../../lib/types";
import Table from "./Table";

const CouponForm = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (body: object) => api.post("/admin/coupons", body),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] }); onClose(); },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); create.mutate(Object.fromEntries(new FormData(event.currentTarget))); };
  return (
    <Dialog title="Add a coupon" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input label="Code" name="code" required minLength={2} maxLength={40} className="uppercase" />
        <Select label="Type" name="type"><option value="percent">Percent off</option><option value="fixed">Dollars off</option></Select>
        <Input label="Amount" name="value" type="number" min="0.01" step="0.01" required />
        <Input label="Minimum order in USD" name="minCartValue" type="number" min="0" step="0.01" />
        <Input label="Total uses" name="maxUses" type="number" min="1" hint="Leave empty for no limit" />
        <Input label="Ends on" name="expiresAt" type="date" hint="Leave empty to keep it running" />
        <div className="sm:col-span-2"><FormError>{create.isError && errorMessage(create.error)}</FormError></div>
        <div className="flex justify-end gap-3 sm:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={create.isPending}>Add coupon</Button></div>
      </form>
    </Dialog>
  );
};

const AdminCoupons = () => {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Coupon | null>(null);
  const coupons = useQuery({ queryKey: ["admin", "coupons"], queryFn: async () => (await api.get<{ coupons: Coupon[] }>("/admin/coupons", { params: { limit: 100 } })).data.coupons });
  const settled = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] }), onError: (e: Error) => toast(errorMessage(e), "error"), onSettled: () => setRemoving(null) };
  const toggle = useMutation({ mutationFn: (c: Coupon) => api.put(`/admin/coupons/${c._id}`, { isActive: !c.isActive }), ...settled });
  const remove = useMutation({ mutationFn: (c: Coupon) => api.delete(`/admin/coupons/${c._id}`), ...settled });
  return (
    <>
      <PageTitle title="Coupons">{isAdmin && <Button onClick={() => setAdding(true)}>Add a coupon</Button>}</PageTitle>
      {coupons.isPending ? <Skeleton className="h-64" /> : coupons.isError ? <Failed message={errorMessage(coupons.error)} retry={() => void coupons.refetch()} /> : !coupons.data.length ? <Empty title="No coupons yet" /> : (
        <Table label="Coupons" head={["Code", "Discount", "Minimum", "Used", "Ends", "Status", ""]}>
          {coupons.data.map((c) => {
            const ended = c.expiresAt !== null && new Date(c.expiresAt) < new Date();
            return (
              <tr key={c._id}>
                <td className="font-medium">{c.code}</td>
                <td>{c.type === "percent" ? `${c.value}%` : money(c.value)}</td>
                <td className="text-muted">{c.minCartValue ? money(c.minCartValue) : "None"}</td>
                <td className="tabular-nums">{c.usedCount}{c.maxUses !== null && ` of ${c.maxUses}`}</td>
                <td className="text-muted">{c.expiresAt ? date(c.expiresAt) : "No end date"}</td>
                <td><Badge tone={c.isActive && !ended ? "good" : "neutral"}>{ended ? "Ended" : c.isActive ? "Active" : "Off"}</Badge></td>
                <td className="whitespace-nowrap text-right">{isAdmin && <><button onClick={() => toggle.mutate(c)} disabled={toggle.isPending} className="p-1 underline">Turn {c.isActive ? "off" : "on"}</button> <button onClick={() => setRemoving(c)} className="p-1 text-danger underline">Delete</button></>}</td>
              </tr>
            );
          })}
        </Table>
      )}
      {adding && <CouponForm onClose={() => setAdding(false)} />}
      {removing && <Confirm title={`Delete ${removing.code}?`} action="Delete" loading={remove.isPending} onConfirm={() => remove.mutate(removing)} onClose={() => setRemoving(null)}>Orders that already used it aren't affected.</Confirm>}
    </>
  );
};

export default AdminCoupons;
