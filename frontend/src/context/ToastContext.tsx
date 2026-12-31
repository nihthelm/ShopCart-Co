import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";

type Kind = "success" | "error" | "info";
interface Toast { id: number; message: string; kind: Kind }
interface ToastApi { toast: (message: string, kind?: Kind) => void }

const ToastContext = createContext<ToastApi | null>(null);
const icons = { success: CircleCheck, error: CircleX, info: Info };

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const toast = useCallback((message: string, kind: Kind = "info") => {
    const id = nextId.current++;
    setToasts((all) => [...all.slice(-2), { id, message, kind }]);
    setTimeout(() => dismiss(id), kind === "error" ? 7000 : 4000);
  }, [dismiss]);

  return (
    <ToastContext value={useMemo(() => ({ toast }), [toast])}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:right-6 sm:items-end">
        {toasts.map(({ id, message, kind }) => {
          const Icon = icons[kind];
          return (
            <div key={id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-lg">
              <Icon className={`mt-0.5 size-4 shrink-0 ${kind === "error" ? "text-red-300" : "text-emerald-300"}`} aria-hidden />
              <p className="flex-1">{message}</p>
              <button onClick={() => dismiss(id)} aria-label="Dismiss" className="-m-1 p-1 text-white/60 hover:text-white"><X className="size-4" /></button>
            </div>
          );
        })}
      </div>
    </ToastContext>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const api = use(ToastContext);
  if (!api) throw new Error("useToast needs ToastProvider");
  return api;
};
