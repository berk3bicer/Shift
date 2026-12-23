"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui";

/** Çizelgenin altındaki ek bilgi: kapalıyken tek satır özet, tıklayınca ayrıntı. */
export default function FoldCard({ title, summary, attention = false, className, children }: {
  title: string;
  summary: ReactNode;
  attention?: boolean; // özet bir iş bekliyor
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Card className={cn("overflow-hidden", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle"
      >
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
          <span className="block shrink-0 text-sm font-medium text-ink">{title}</span>
          <span className={cn("block text-[13px]", attention ? "font-medium text-warning-ink" : "text-muted")}>{summary}</span>
        </span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && <div id={id} className="border-t border-line">{children}</div>}
    </Card>
  );
}
