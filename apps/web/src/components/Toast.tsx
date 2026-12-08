import { useState, useCallback, createContext, useContext } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface Toast {
  id: number;
  message: string;
  variant: "default" | "destructive";
}

let toastId = 0;

const ToastContext = createContext<{
  toasts: Toast[];
  toast: (message: string, variant?: "default" | "destructive") => void;
  dismiss: (id: number) => void;
}>({ toasts: [], toast: () => {}, dismiss: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, variant: "default" | "destructive" = "default") => {
    const id = ++toastId;
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <div className="pointer-events-none fixed bottom-16 md:bottom-4 right-4 z-50 flex w-[min(300px,100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === "destructive" ? "alert" : "status"}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-4 py-3 shadow-lg break-words animate-in slide-in-from-right",
              t.variant === "destructive"
                ? "bg-destructive text-destructive-foreground border-destructive"
                : "bg-card text-card-foreground border-border",
            )}
          >
            <span className="min-w-0 flex-1 text-sm">{t.message}</span>
            <button
              aria-label="关闭提示"
              onClick={() => dismiss(t.id)}
              className="pointer-events-auto opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
