"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

// Uzun listenin kalanı: düğme yerini satırlara bırakır, klavye odağı ilk satıra geçer.
export default function MoreRows({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>("a, button")?.focus();
  }, [open]);

  if (open) return <ul ref={list} className={className}>{children}</ul>;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex w-full items-center gap-3 px-5 py-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
    >
      <ChevronDown aria-hidden="true" className="size-[18px]" />
      {label}
    </button>
  );
}
