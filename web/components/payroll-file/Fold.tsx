"use client";

import { useState, type ReactNode } from "react";

/** Kapalı duran ayrıntı. force: içinde eksik bir şey varsa açılır, tamamlanınca kendiliğinden kapanmaz. */
export default function Fold({ title, initial = false, force = false, children }: { title: string; initial?: boolean; force?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial || force);
  if (force && !open) setOpen(true);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-10 cursor-pointer items-center text-sm font-medium text-ink-soft">{title}</summary>
      {children}
    </details>
  );
}
