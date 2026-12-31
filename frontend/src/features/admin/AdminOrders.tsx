import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Confirm, Failed, PageTitle, Pagination, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { date, money, orderNumber, titleCase } from "../../lib/format";
import { ORDER_STATUSES, type Order, type OrderPage, type OrderStatus as Status } from "../../lib/types";
import OrderStatus from "../orders/OrderStatus";
import Table from "./Table";

/** What each status can move to. The API checks this too. */
const NEXT: Record<Status, { to: Status; label: string; careful?: boolean }[]> = {
  pending: [{ to: "cancelled", label: "Cancel", careful: true }],
  processing: [{ to: "shipped", label: "Mark shipped" }, { to: "refunded", label: "Refund", careful: true }],
  shipped: [{ to: "delivered", label: "Mark delivered" }],
  delivered: [{ to: "refunded", label: "Refund", careful: true }],
  cancelled: [],
  refunded: [],
};

const AdminOrders = () => {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState({ status: "", search: "", page: 1 });
  const [asking, setAsking] = useState<{ order: Order; to: Status; label: string } | null>(null);
  const orders = useQuery({ queryKey: ["orders", "admin", filter], queryFn: async () => (await api.get<OrderPage>("/admin/orders", { params: { ...filter, limit: 20 } })).data, placeholderData: (p) => p });
  const move = useMutation({
    mutationFn: ({ order, to }: { order: Order; to: Status }) => api.patch(`/admin/orders/${order._id}/status`, { status: to }),
    onSuccess: async (_, { order, to }) => { toast(`Order ${orderNumber(order._id)} is now ${to}`, "success"); await queryClient.invalidateQueries(); },
    onError: (e) => toast(errorMessage(e), "error"),
    onSettled: () => setAsking(null),
  });
  const control = "h-10 rounded-md border border-ink/25 bg-white px-3 text-sm";
  return (
    <>
      <PageTitle title="Orders">
        <div className="flex flex-wrap gap-3">
          {isAdmin && <input type="search" aria-label="Search by customer" placeholder="Search by customer" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value, page: 1 })} className={control} />}
          <select aria-label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value, page: 1 })} className={control}>
            <option value="">All statuses</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </select>
        </div>
      </PageTitle>
      {orders.isPending ? <Skeleton className="h-96" /> : orders.isError ? <Failed message={errorMessage(orders.error)} retry={() => void orders.refetch()} /> : !orders.data.orders.length ? <p className="text-muted">No orders match.</p> : (
        <>
          <Table label="Orders" head={["Order", "Customer", "Items", "Total", "Status", ""]}>
            {orders.data.orders.map((o) => (
              <tr key={o._id}>
                <td className="whitespace-nowrap"><span className="font-medium">{orderNumber(o._id)}</span><br /><span className="text-muted">{date(o.createdAt)}</span></td>
                <td>{o.user}</td>
                <td className="max-w-52 truncate text-muted" title={o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}>{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</td>
                <td className="tabular-nums">{money(o.totalAmount)}</td>
                <td><OrderStatus order={o} /></td>
                <td className="whitespace-nowrap text-right">
                  {isAdmin && o.status && o.paymentStatus !== "refunding" && NEXT[o.status].map(({ to, label, careful }) => (
                    <button key={to} disabled={move.isPending} onClick={() => (careful ? setAsking({ order: o, to, label }) : move.mutate({ order: o, to }))} className={`p-1 underline disabled:opacity-50 ${careful ? "text-danger" : ""}`}>{label}</button>
                  ))}
                </td>
              </tr>
            ))}
          </Table>
          <Pagination page={filter.page} totalPages={orders.data.totalPages} onChange={(page) => setFilter({ ...filter, page })} />
        </>
      )}
      {asking && (
        <Confirm title={`${asking.label} order ${orderNumber(asking.order._id)}?`} action={asking.label} loading={move.isPending} onConfirm={() => move.mutate(asking)} onClose={() => setAsking(null)}>
          {asking.order.paymentStatus === "paid" ? `${money(asking.order.totalAmount)} is returned to the customer. This can't be undone.` : "The customer hasn't been charged. This can't be undone."}
        </Confirm>
      )}
    </>
  );
};

export default AdminOrders;
