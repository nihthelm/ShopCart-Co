import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ButtonLink, Empty, Failed, PageTitle, Pagination, Photo, Skeleton } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import { date, money, orderNumber, titleCase } from "../../lib/format";
import { ORDER_STATUSES, type OrderPage } from "../../lib/types";
import OrderStatus from "./OrderStatus";

const OrderHistory = () => {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const orders = useQuery({
    queryKey: ["orders", { status, page }],
    queryFn: async () => (await api.get<OrderPage>("/orders/me", { params: { status, page, limit: 10 } })).data,
    placeholderData: (previous) => previous,
  });
  return (
    <>
      <PageTitle title="Your orders">
        <select aria-label="Status" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})} className="h-10 rounded-md border border-ink/25 bg-white px-3 text-sm">
          <option value="">All orders</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
      </PageTitle>
      {orders.isPending ? <Skeleton className="h-64" />
        : orders.isError ? <Failed message={errorMessage(orders.error)} retry={() => void orders.refetch()} />
        : !orders.data.orders.length ? <Empty title={status ? `No ${status} orders` : "No orders yet"} action={!status && <ButtonLink to="/shop">Browse the shop</ButtonLink>} />
        : (
          <>
            <ul className="divide-y divide-line border-y border-line">
              {orders.data.orders.map((order) => (
                <li key={order._id} className="relative flex items-center gap-4 py-5 hover:bg-paper/60 sm:gap-6">
                  <div className="flex shrink-0 -space-x-6">
                    {order.items.slice(0, 3).map((item) => <Photo key={item.productId} src={item.image} alt="" width={140} className="h-18 w-14 rounded border-2 border-white" />)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link to={`/orders/${order._id}`} className="font-medium after:absolute after:inset-0">Order {orderNumber(order._id)}</Link>
                    <p className="mt-0.5 truncate text-sm text-muted">{date(order.createdAt)} · {order.items.map((i) => i.name).join(", ")}</p>
                    <div className="mt-2"><OrderStatus order={order} /></div>
                  </div>
                  <p className="shrink-0 font-medium tabular-nums">{money(order.totalAmount)}</p>
                </li>
              ))}
            </ul>
            <Pagination page={page} totalPages={orders.data.totalPages} onChange={(next) => setParams({ ...(status && { status }), page: String(next) })} />
          </>
        )}
    </>
  );
};

export default OrderHistory;
