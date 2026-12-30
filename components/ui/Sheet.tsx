"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = { open: boolean; title: string; closeLabel: string; onClose: () => void; children: ReactNode };

/** Native dialog: focus trapping, Escape and the inert background come from the browser. */
export function Sheet({ open, title, closeLabel, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    /* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click closes the native dialog; Escape is handled by the dialog */
    <dialog
      ref={ref}
      aria-label={title}
      className="sheet"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="p-6 md:p-9">
        <div className="flex items-start justify-between gap-6">
          <h2 className="display text-3xl">{title}</h2>
          <button type="button" className="thread min-h-11 shrink-0 font-semibold" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}
