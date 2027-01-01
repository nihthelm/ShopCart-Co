import { ChevronLeft, ChevronRight, LoaderCircle, Minus, Plus, Star } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { imageSizes, imageUrl } from "../../lib/format";

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

/* ── Buttons ── */

const button = "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const variants = {
  primary: "bg-accent text-white hover:bg-accent-dark",
  outline: "border border-ink/25 bg-white text-ink hover:border-ink",
  ghost: "text-ink hover:bg-paper",
  danger: "border border-danger/40 bg-white text-danger hover:bg-danger-soft",
};
const sizes = { sm: "h-9 px-3 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-7 text-base" };
interface Look { variant?: keyof typeof variants; size?: keyof typeof sizes }

export const Button = ({ variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...rest }: ComponentProps<"button"> & Look & { loading?: boolean }) => (
  <button type={type} disabled={disabled || loading} aria-busy={loading} className={cx(button, variants[variant], sizes[size], className)} {...rest}>
    {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
    {children}
  </button>
);
export const ButtonLink = ({ variant = "primary", size = "md", className, ...rest }: LinkProps & Look) => (
  <Link className={cx(button, variants[variant], sizes[size], className as string)} {...rest} />
);

/* ── Forms ── */

const control = "w-full rounded-md border border-ink/25 bg-white px-3 text-sm placeholder:text-muted/70 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/30 disabled:bg-paper";

const Field = ({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
    {children}
    {(error || hint) && <p id={`${id}-note`} className={cx("mt-1.5 text-sm", error ? "text-danger" : "text-muted")}>{error || hint}</p>}
  </div>
);
interface FieldProps { label: string; hint?: ReactNode; error?: string }

export const Input = ({ label, hint, error, className, ...rest }: ComponentProps<"input"> & FieldProps) => {
  const id = useId();
  return (
    <Field {...{ id, label, hint, error }}>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `${id}-note` : undefined} className={cx(control, "h-11", className)} {...rest} />
    </Field>
  );
};
export const Textarea = ({ label, hint, error, className, ...rest }: ComponentProps<"textarea"> & FieldProps) => {
  const id = useId();
  return <Field {...{ id, label, hint, error }}><textarea id={id} rows={4} className={cx(control, "py-2.5", className)} {...rest} /></Field>;
};
export const Select = ({ label, hint, error, className, ...rest }: ComponentProps<"select"> & FieldProps) => {
  const id = useId();
  return <Field {...{ id, label, hint, error }}><select id={id} className={cx(control, "h-11", className)} {...rest} /></Field>;
};
export const PasswordInput = (props: Omit<ComponentProps<typeof Input>, "type">) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-16" />
      <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} className="absolute right-3 top-[38px] text-sm font-medium text-muted hover:text-ink">
        {shown ? "Hide" : "Show"}<span className="sr-only"> password</span>
      </button>
    </div>
  );
};

export const Quantity = ({ value, max, onChange, disabled, label }: { value: number; max: number; onChange: (qty: number) => void; disabled?: boolean; label: string }) => (
  <div role="group" aria-label={`Quantity of ${label}`} className="inline-flex h-11 items-center rounded-md border border-ink/25">
    <button type="button" aria-label="One less" disabled={disabled || value <= 1} onClick={() => onChange(value - 1)} className="grid size-10 place-items-center disabled:opacity-30"><Minus className="size-4" /></button>
    <span aria-live="polite" className="w-7 text-center text-sm font-medium tabular-nums">{value}</span>
    <button type="button" aria-label="One more" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="grid size-10 place-items-center disabled:opacity-30"><Plus className="size-4" /></button>
  </div>
);

/* ── Display ── */

const tones = {
  neutral: "bg-paper text-muted", good: "bg-accent-soft text-accent-dark", warn: "bg-warn-soft text-warn", bad: "bg-danger-soft text-danger",
};
export const Badge = ({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) => (
  <span className={cx("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>
);

export const Stars = ({ rating, count }: { rating: number; count?: number }) => (
  <span className="inline-flex items-center gap-1.5 text-sm">
    <span className="flex" role="img" aria-label={`Rated ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={cx("size-3.5", n <= Math.round(rating) ? "fill-ink text-ink" : "fill-line text-line")} />)}
    </span>
    {count !== undefined && <span className="text-muted">{rating.toFixed(1)} ({count})</span>}
  </span>
);

/** A product photo that keeps its shape while loading and when there is no picture. `sizes` says how wide it is shown, so the browser can pick a width up to `width`. `ratio` must match the shape in `className`. */
export const Photo = ({ src, alt, width, sizes, ratio, className, eager }: { src?: string; alt: string; width: number; sizes?: string; ratio?: string; className?: string; eager?: boolean }) => (
  <div className={cx("overflow-hidden bg-paper", className)}>
    {src
      ? <img sizes={sizes} srcSet={sizes && imageSizes(src, width, ratio)} src={imageUrl(src, width, ratio)} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" className="size-full object-cover" />
      : <div className="grid size-full place-items-center p-2 text-center text-xs text-muted">No photo yet</div>}
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cx("animate-pulse rounded-md bg-line/70", className)} />;

export const PageTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <title>{`${title} | ShopCart Co.`}</title>
    <h1 className="text-3xl sm:text-4xl">{title}</h1>
    {children}
  </div>
);

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="rounded-lg bg-paper px-6 py-16 text-center">
    <h2 className="text-xl">{title}</h2>
    {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
    {action && <div className="mt-6">{action}</div>}
  </div>
);
export const Failed = ({ message, retry }: { message: string; retry?: () => void }) => (
  <Empty title="That didn't load" action={retry && <Button variant="outline" onClick={retry}>Try again</Button>}>{message}</Empty>
);
export const FormError = ({ children }: { children?: ReactNode }) =>
  children ? <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">{children}</p> : null;

/** The free hosting plan sleeps when idle, so say why the first load is slow. */
export const WakingUp = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(timer); }, []);
  return slow ? <p role="status" className="mb-6 rounded-md bg-paper px-4 py-3 text-sm text-muted">The server is waking up. The first visit can take up to a minute.</p> : null;
};

export const Pagination = ({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) =>
  totalPages <= 1 ? null : (
    <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-4 text-sm">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft className="size-4" />Previous</Button>
      <span className="text-muted">Page {page} of {totalPages}</span>
      <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next<ChevronRight className="size-4" /></Button>
    </nav>
  );

export const Dialog = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg bg-white p-0 shadow-xl">
      <div className="p-6"><h2 id={id} className="mb-4 text-xl">{title}</h2>{children}</div>
    </dialog>
  );
};
export const Confirm = ({ title, children, action, onConfirm, onClose, loading }: { title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void; loading?: boolean }) => (
  <Dialog title={title} onClose={onClose}>
    <div className="text-muted">{children}</div>
    <div className="mt-6 flex justify-end gap-3">
      <Button variant="outline" onClick={onClose}>Go back</Button>
      <Button variant="danger" onClick={onConfirm} loading={loading}>{action}</Button>
    </div>
  </Dialog>
);
