import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Failed, PageTitle, Skeleton } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import { money, plural, titleCase } from "../../lib/format";
import type { Analytics, Stats } from "../../lib/types";
import Table from "./Table";

const RANGES = [7, 30, 90];
const compact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The API returns only days with sales. Days without any are zero, not missing. */
const everyDay = (rows: Analytics["dailyRevenue"], days: number) => {
  const known = new Map(rows.map((r) => [r._id, r]));
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.now() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, revenue: known.get(day)?.revenue ?? 0, orders: known.get(day)?.orders ?? 0 };
  });
};

const Panel = ({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-line p-5 sm:p-6 ${className}`}><h2 className="mb-5 text-lg">{title}</h2>{children}</section>
);
const Figure = ({ label, value }: { label: string; value: string }) => (
  <div className="border-l-2 border-line pl-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 font-display text-2xl font-semibold sm:text-3xl">{value}</p></div>
);

/** Bars with every value written beside them, so nothing depends on colour or hovering. */
const Bars = ({ rows, format }: { rows: { key: string; label: string; value: number; note?: string }[]; format: (value: number) => string }) => {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (!rows.length) return <p className="text-sm text-muted">Nothing in this period.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.key} title={r.note}>
          <div className="mb-1.5 flex justify-between gap-4 text-sm"><span className="truncate">{r.label}</span><span className="shrink-0 tabular-nums text-muted">{format(r.value)}</span></div>
          <div className="h-2" aria-hidden><div className="h-full rounded-r bg-accent" style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
};

const RevenueTooltip = ({ active, payload }: { active?: boolean; payload?: readonly { payload: ReturnType<typeof everyDay>[number] }[] }) => {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className="rounded-md bg-ink px-3 py-2 text-sm text-white shadow-lg"><p className="font-semibold">{money(row.revenue)}</p><p className="text-white/75">{shortDay(row.day)}, {plural(row.orders, "order")}</p></div>;
};

const AdminDashboard = () => {
  const [days, setDays] = useState(30);
  const [asTable, setAsTable] = useState(false);
  const stats = useQuery({ queryKey: ["admin", "stats"], queryFn: async () => (await api.get<Stats>("/admin/stats")).data });
  const analytics = useQuery({ queryKey: ["admin", "analytics", days], queryFn: async () => (await api.get<Analytics>("/admin/analytics", { params: { days } })).data, placeholderData: (p) => p });

  if (stats.isError || analytics.isError) return <Failed message={errorMessage(stats.error ?? analytics.error)} retry={() => { void stats.refetch(); void analytics.refetch(); }} />;
  if (stats.isPending || analytics.isPending) return <><PageTitle title="Dashboard" /><Skeleton className="h-20" /><Skeleton className="mt-8 h-80" /></>;

  const daily = everyDay(analytics.data.dailyRevenue, days);
  const total = daily.reduce((sum, d) => sum + d.revenue, 0);
  return (
    <>
      <PageTitle title="Dashboard">
        <div role="group" aria-label="Period" className="flex rounded-md border border-ink/25 p-0.5">
          {RANGES.map((d) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={`h-8 rounded px-3 text-sm ${days === d ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{d} days</button>)}
        </div>
      </PageTitle>
      <div className="mb-10 grid grid-cols-2 gap-6 lg:grid-cols-4">
        <Figure label="Revenue, all time" value={money(stats.data.totalRevenue)} />
        <Figure label="Orders" value={stats.data.totalOrders.toLocaleString()} />
        <Figure label="Products" value={stats.data.totalProducts.toLocaleString()} />
        <Figure label="Customers" value={stats.data.totalUsers.toLocaleString()} />
      </div>
      <div className={`grid gap-6 lg:grid-cols-2 ${analytics.isPlaceholderData ? "opacity-60" : ""}`}>
        <Panel title={`Revenue, last ${days} days`} className="lg:col-span-2">
          <div className="-mt-3 mb-5 flex items-baseline justify-between gap-4 text-sm"><p className="text-muted">{money(total)} from {plural(daily.reduce((s, d) => s + d.orders, 0), "paid order")}</p><button onClick={() => setAsTable(!asTable)} className="shrink-0 font-medium underline">{asTable ? "Show chart" : "Show table"}</button></div>
          {asTable ? (
            <div className="max-h-72 overflow-y-auto"><Table label="Daily revenue" head={["Day", "Orders", "Revenue"]}>{daily.filter((d) => d.orders).map((d) => <tr key={d.day}><td>{shortDay(d.day)}</td><td>{d.orders}</td><td className="tabular-nums">{money(d.revenue)}</td></tr>)}</Table></div>
          ) : (
            <div className="h-72" role="img" aria-label={`Daily revenue, ${money(total)} in total. Use “Show table” for each day.`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="#e2e3dc" />
                  <XAxis dataKey="day" tickFormatter={shortDay} minTickGap={48} tickLine={false} axisLine={{ stroke: "#e2e3dc" }} tick={{ fill: "#5f625c", fontSize: 12 }} dy={6} />
                  <YAxis tickFormatter={(v: number) => compact.format(v)} width={52} tickLine={false} axisLine={false} tick={{ fill: "#5f625c", fontSize: 12 }} />
                  <Tooltip content={<RevenueTooltip />} cursor={{ stroke: "#5f625c", strokeWidth: 1 }} />
                  <Area dataKey="revenue" type="linear" stroke="#1d5c45" strokeWidth={2} fill="#1d5c45" fillOpacity={0.08} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
        <Panel title="Best sellers by revenue" className="self-start"><Bars format={money} rows={analytics.data.topProducts.map((p) => ({ key: p._id, label: p.name, value: p.revenue, note: `${plural(p.unitsSold, "unit")} sold` }))} /></Panel>
        <div className="space-y-6">
          <Panel title="Orders by status, all time"><Bars format={(v) => v.toLocaleString()} rows={analytics.data.statusBreakdown.map((s) => ({ key: s._id, label: titleCase(s._id), value: s.count })).sort((a, b) => b.value - a.value)} /></Panel>
          <Panel title="Running low">
            {analytics.data.lowStock.length ? (
              <ul className="divide-y divide-line text-sm">{analytics.data.lowStock.map((p) => <li key={p._id} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0"><span className="truncate">{p.name}</span><span className={`shrink-0 font-medium ${p.stock === 0 ? "text-danger" : "text-warn"}`}>{p.stock === 0 ? "Sold out" : `${p.stock} left`}</span></li>)}</ul>
            ) : <p className="text-sm text-muted">Everything has more than 10 in stock.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
};

export default AdminDashboard;
