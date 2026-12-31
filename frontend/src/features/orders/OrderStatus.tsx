import { Badge } from "../../components/common/ui";
import { titleCase } from "../../lib/format";
import type { Order } from "../../lib/types";

const tones = { pending: "warn", processing: "neutral", shipped: "neutral", delivered: "good", cancelled: "bad", refunded: "bad" } as const;

const OrderStatus = ({ order: { status, paymentStatus } }: { order: Pick<Order, "status" | "paymentStatus"> }) => (
  <span className="inline-flex flex-wrap gap-1.5">
    <Badge tone={status ? tones[status] : "neutral"}>{status ? titleCase(status) : "Older order"}</Badge>
    {paymentStatus === "unpaid" && status !== "cancelled" && <Badge tone="warn">Not paid</Badge>}
    {paymentStatus === "refunding" && <Badge tone="warn">Refund in progress</Badge>}
    {paymentStatus === "refunded" && status !== "refunded" && <Badge>Refunded</Badge>}
  </span>
);

export default OrderStatus;
