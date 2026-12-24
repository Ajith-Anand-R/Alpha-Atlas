import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, AlertTriangle, Check, Info, X } from "lucide-react";
import type { ToastItem } from "../types";

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  const iconFor = (kind: ToastItem["kind"]) => {
    switch (kind) {
      case "success":
        return <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--success)" }} />;
      case "warning":
        return <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--warning)" }} />;
      case "error":
        return <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--danger)" }} />;
      default:
        return <Info className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />;
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-[80] flex w-[calc(100vw-2rem)] max-w-[340px] flex-col gap-1.5 md:bottom-4 md:right-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            className="surface-popover pointer-events-auto flex items-center gap-2.5 rounded-md px-3 py-2 text-[12px] text-[var(--text-primary)]"
          >
            {iconFor(t.kind)}
            <span className="min-w-0 flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
