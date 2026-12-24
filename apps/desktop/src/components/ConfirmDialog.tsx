import * as Dialog from "@radix-ui/react-dialog";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  danger = true,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70]" style={{ background: "var(--bg-overlay)" }} />
        <Dialog.Content className="surface-overlay fixed left-1/2 top-1/2 z-[70] w-[92vw] max-w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-lg p-5">
          <Dialog.Title className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {description}
          </Dialog.Description>
          <div className="mt-5 flex items-center justify-end gap-2">
            <Dialog.Close asChild>
              <button type="button" className="btn-secondary h-8 px-3">
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={async () => {
                await onConfirm();
                onOpenChange(false);
              }}
              className={danger ? "btn-danger h-8 px-3" : "btn-primary h-8 px-3"}
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
