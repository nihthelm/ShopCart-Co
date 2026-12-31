import type { ReactNode } from "react";

export const Panel = ({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-line p-5 sm:p-6 ${className}`}><h2 className="mb-5 text-lg">{title}</h2>{children}</section>
);
export const Figure = ({ label, value }: { label: string; value: string }) => (
  <div className="border-l-2 border-line pl-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 font-display text-2xl font-semibold sm:text-3xl">{value}</p></div>
);
