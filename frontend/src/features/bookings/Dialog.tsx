import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export const primaryButton =
  "rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white enabled:cursor-pointer hover:bg-ink disabled:opacity-50";

export function Dialog({
  title,
  onClose,
  pending,
  children,
}: {
  title: string;
  onClose: () => void;
  pending: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-background p-6 text-primary backdrop:bg-ink/50 wrap-anywhere"
    >
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 id="dialog-title" className="font-display text-3xl">
          {title}
        </h2>
        <button
          aria-label="Close"
          disabled={pending}
          onClick={onClose}
          className="cursor-pointer rounded-full bg-mint p-2"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
