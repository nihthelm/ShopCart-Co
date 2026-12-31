import type { ReactNode } from "react";
import { money } from "../../lib/format";
import type { Breakdown } from "../../lib/types";

const Row = ({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 ${strong ? "border-t border-line pt-3 text-base font-semibold" : ""}`}><dt className={strong ? "" : "text-muted"}>{label}</dt><dd className="tabular-nums">{children}</dd></div>
);

/** Shows totals exactly as the API worked them out. */
const OrderSummary = ({ breakdown: b, couponCode }: { breakdown: Breakdown; couponCode?: string }) => (
  <dl className="space-y-3 text-sm">
    <Row label="Subtotal">{money(b.subtotal)}</Row>
    {b.couponDiscount > 0 && <Row label={`Discount${couponCode ? ` (${couponCode})` : ""}`}>−{money(b.couponDiscount)}</Row>}
    <Row label="Tax">{money(b.tax)}</Row>
    <Row label="Shipping">{b.shipping ? money(b.shipping) : "Free"}</Row>
    <Row label="Total" strong>{money(b.totalAmount)}</Row>
  </dl>
);

export default OrderSummary;
