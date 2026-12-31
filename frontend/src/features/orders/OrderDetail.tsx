import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Download, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import OrderSummary from "../../components/common/OrderSummary";
import { Button, Confirm, Failed, PageTitle, Photo, Skeleton } from "../../components/common/ui";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { charge, date, money, orderNumber } from "../../lib/format";
import type { Order } from "../../lib/types";
import OrderStatus from "./OrderStatus";

const OrderDetail = () => {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const placed = params.has("placed");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);

  const { data: order, isPending, error, refetch } = useQuery({
    queryKey: ["orders", id],
    queryFn: async () => (await api.get<Order>(`/orders/${id}`)).data,
    // A card payment is confirmed by Stripe's webhook, which can arrive a moment after the shopper does
    refetchInterval: ({ state }) => (placed && state.data?.paymentStatus === "unpaid" && state.dataUpdateCount < 30 ? 2000 : false),
  });
  const cancel = useMutation({
    mutationFn: () => api.patch(`/orders/${id}/cancel`),
    onSuccess: async () => { toast(order?.paymentStatus === "paid" ? "Order cancelled. Your refund is on its way." : "Order cancelled", "success"); await queryClient.invalidateQueries(); },
    onError: (e) => toast(errorMessage(e), "error"),
    onSettled: () => setCancelling(false),
  });

  const invoice = useMutation({
    mutationFn: async () => (await api.get<{ url: string }>(`/orders/${id}/invoice`)).data.url,
    // The link is made for this click and stops working after five minutes
    onSuccess: (url) => window.location.assign(url),
    onError: (e) => toast(errorMessage(e), "error"),
  });

  if (isPending) return <Skeleton className="h-96" />;
  if (error) return <Failed message={errorMessage(error)} retry={() => void refetch()} />;

  const waiting = placed && order.paymentStatus === "unpaid" && order.status === "pending";
  const address = order.shippingAddress;
  return (
    <>
      {placed && order.status !== "cancelled" && (
        <div role="status" className="mb-8 flex items-start gap-3 rounded-lg bg-accent-soft p-5 text-accent-dark">
          {waiting ? <LoaderCircle className="mt-0.5 size-5 animate-spin" aria-hidden /> : <CircleCheck className="mt-0.5 size-5" aria-hidden />}
          <div><p className="font-semibold">{waiting ? "Confirming your payment" : "Thank you, your order is confirmed"}</p><p className="mt-0.5 text-sm">{waiting ? "This usually takes a few seconds." : "We're getting it ready."}</p></div>
        </div>
      )}
      <PageTitle title={`Order ${orderNumber(order._id)}`}><OrderStatus order={order} /></PageTitle>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
        <ul className="divide-y divide-line self-start border-y border-line">
          {order.items.map((item) => (
            <li key={item.productId} className="flex items-center gap-4 py-4">
              <Photo src={item.image} alt="" width={160} className="h-20 w-16 shrink-0 rounded" />
              <div className="min-w-0 flex-1"><Link to={`/products/${item.productId}`} className="font-medium hover:underline">{item.name}</Link><p className="text-sm text-muted">{money(item.price)} × {item.qty}</p></div>
              <p className="tabular-nums">{money(item.price * item.qty)}</p>
            </li>
          ))}
        </ul>
        <aside className="space-y-6 self-start rounded-lg bg-paper p-6 text-sm">
          <OrderSummary breakdown={order} couponCode={order.couponCode} />
          {order.chargeCurrency && order.chargeCurrency !== "USD" && order.chargeAmount && <p className="text-muted">Charged as {charge(order.chargeAmount, order.chargeCurrency)} at {order.exchangeRate} per US dollar.</p>}
          <div className="border-t border-line pt-5"><p className="font-medium">Placed</p><p className="mt-1 text-muted">{date(order.createdAt)}, {order.paymentMethod === "razorpay" ? "paid through Razorpay" : "paid by card"}</p></div>
          {address && <div><p className="font-medium">Delivering to</p><p className="mt-1 text-muted">{address.street}<br />{address.city}, {address.state} {address.zip}<br />{address.country}</p></div>}
          {order.invoiceKey && <Button variant="outline" className="w-full" loading={invoice.isPending} onClick={() => invoice.mutate()}><Download className="size-4" aria-hidden />Download invoice</Button>}
          {(order.status === "pending" || order.status === "processing") && order.paymentStatus !== "refunding" && <Button variant="danger" className="w-full" onClick={() => setCancelling(true)}>Cancel order</Button>}
        </aside>
      </div>
      {cancelling && (
        <Confirm title="Cancel this order?" action="Cancel order" loading={cancel.isPending} onConfirm={() => cancel.mutate()} onClose={() => setCancelling(false)}>
          {order.paymentStatus === "paid" ? `${money(order.totalAmount)} goes back to the way you paid. Banks can take a few days to show it.` : "You haven't been charged for it."}
        </Confirm>
      )}
    </>
  );
};

export default OrderDetail;
