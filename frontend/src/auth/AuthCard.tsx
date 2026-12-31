import type { ReactNode } from "react";

const AuthCard = ({ title, intro, children, footer }: { title: string; intro?: string; children: ReactNode; footer?: ReactNode }) => (
  <div className="mx-auto max-w-sm py-4 sm:py-10">
    <title>{`${title} | ShopCart Co.`}</title>
    <h1 className="text-3xl">{title}</h1>
    {intro && <p className="mt-2 text-muted">{intro}</p>}
    <div className="mt-8 space-y-5">{children}</div>
    {footer && <p className="mt-8 text-sm text-muted [&_a]:font-medium [&_a]:text-ink [&_a]:underline">{footer}</p>}
  </div>
);

export default AuthCard;
