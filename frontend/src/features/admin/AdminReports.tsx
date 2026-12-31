import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Empty, Failed, PageTitle, Skeleton } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import { money, plural } from "../../lib/format";
import type { SalesReports } from "../../lib/types";
import { Figure, Panel } from "./panels";
import Table from "./Table";

type Month = Extract<SalesReports, { enabled: true }>["monthly"][number];

const compact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const monthName = (month: string, style: "short" | "long" = "short") =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: style, year: style === "long" ? "numeric" : "2-digit", timeZone: "UTC" });
const isThisMonth = (month: string) => month === new Date().toISOString().slice(0, 7);
const growth = ({ growthPercent }: Month) => (growthPercent === null ? "–" : `${growthPercent > 0 ? "+" : ""}${growthPercent}%`);

const MonthTooltip = ({ active, payload }: { active?: boolean; payload?: readonly { payload: Month }[] }) => {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className="rounded-md bg-ink px-3 py-2 text-sm text-white shadow-lg"><p className="font-semibold">{money(row.revenue)}</p><p className="text-white/75">{monthName(row.month, "long")}, {plural(row.orders, "order")}</p></div>;
};

const AdminReports = () => {
  const { data, isPending, error, refetch } = useQuery({ queryKey: ["admin", "reports"], queryFn: async () => (await api.get<SalesReports>("/admin/reports")).data });

  if (isPending) return <><PageTitle title="Reports" /><Skeleton className="h-20" /><Skeleton className="mt-8 h-80" /></>;
  if (error) return <Failed message={errorMessage(error)} retry={() => void refetch()} />;
  if (!data.enabled) return <><PageTitle title="Reports" /><Empty title="Reports aren't switched on">They start once a PostgreSQL database is connected.</Empty></>;
  if (!data.monthly.length) return <><PageTitle title="Reports" /><Empty title="No sales yet">Paid orders appear here within a few seconds.</Empty></>;

  const { monthly, customers, coupons } = data;
  return (
    <>
      <PageTitle title="Reports" />
      <div className="mb-10 grid grid-cols-2 gap-6 lg:grid-cols-4">
        <Figure label="Paying customers" value={customers.customers.toLocaleString()} />
        <Figure label="Bought more than once" value={customers.repeatCustomers.toLocaleString()} />
        <Figure label="Repeat rate" value={`${customers.repeatRatePercent}%`} />
        <Figure label="Average spend per customer" value={money(customers.averageSpend)} />
      </div>
      <Panel title="Revenue by month">
        <div className="mb-8 h-64" role="img" aria-label="Revenue by month. The table below has every figure.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="#e2e3dc" />
              <XAxis dataKey="month" tickFormatter={(m: string) => monthName(m)} minTickGap={12} tickLine={false} axisLine={{ stroke: "#e2e3dc" }} tick={{ fill: "#5f625c", fontSize: 12 }} dy={6} />
              <YAxis tickFormatter={(v: number) => compact.format(v)} width={52} tickLine={false} axisLine={false} tick={{ fill: "#5f625c", fontSize: 12 }} />
              <Tooltip content={<MonthTooltip />} cursor={{ fill: "#1d5c45", fillOpacity: 0.06 }} />
              <Bar dataKey="revenue" fill="#1d5c45" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <Table label="Revenue by month" head={["Month", "Orders", "New customers", "Revenue", "Change"]}>
          {[...monthly].reverse().map((m) => (
            <tr key={m.month}>
              <td>{monthName(m.month, "long")}{isThisMonth(m.month) && <span className="text-muted"> so far</span>}</td>
              <td className="tabular-nums">{m.orders.toLocaleString()}</td><td className="tabular-nums">{m.newCustomers.toLocaleString()}</td>
              <td className="tabular-nums">{money(m.revenue)}</td><td className="tabular-nums">{growth(m)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Coupons" className="mt-6">
        <Table label="Coupon results" head={["Coupon", "Orders", "Share of orders", "Revenue", "Discount given", "Average order"]}>
          {coupons.map((c) => (
            <tr key={c.code ?? ""}>
              <td>{c.code ?? <span className="text-muted">No coupon</span>}</td><td className="tabular-nums">{c.orders.toLocaleString()}</td><td className="tabular-nums">{c.sharePercent}%</td>
              <td className="tabular-nums">{money(c.revenue)}</td><td className="tabular-nums">{money(c.discount)}</td><td className="tabular-nums">{money(c.averageOrder)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="mt-6 text-sm text-muted">Refunded orders are left out. Months are in UTC.</p>
    </>
  );
};

export default AdminReports;
