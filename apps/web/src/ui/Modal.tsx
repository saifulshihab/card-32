import { type ReactNode, useEffect, useId, useRef } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  /** Omit to make the dialog impossible to dismiss (e.g. a bid that must be made). */
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}

/** A modal built on the native <dialog>: focus trapping, Escape and backdrop come for free. */
export function Modal({ open, title, onClose, children, className = "" }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard equivalent is Escape, handled by onCancel
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) onClose?.();
      }}
      className={`m-auto w-[min(92vw,28rem)] rounded-xl border border-zinc-700 bg-zinc-900 p-6 text-zinc-100 shadow-2xl backdrop:bg-black/60 ${className}`}
    >
      {open ? (
        <>
          <h2 id={titleId} className="mb-4 text-xl font-extrabold">
            {title}
          </h2>
          {children}
        </>
      ) : null}
    </dialog>
  );
}
