"use client";

import { useState, type ReactNode } from "react";

// A <details> panel whose open state survives the page refreshing after the
// form inside it is submitted (a server re-render would otherwise close it
// and hide the "Added" message).
export function AddPanel({ initiallyOpen, children }: { initiallyOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold">Add an announcement</summary>
      {children}
    </details>
  );
}
