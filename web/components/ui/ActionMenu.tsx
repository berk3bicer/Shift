"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { IconButton } from "./Button";

export type MenuAction = { label: string; icon: ReactNode; onSelect: () => void };

/** Üç nokta düğmesi: dar ekranda ikinci planda kalan eylemler. Ana eylem dışarıda durur. */
export function ActionMenu({ label, items }: { label: string; items: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector("button")?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    rootRef.current?.querySelector("button")?.focus();
  };

  function onKey(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault(); // içinde durduğu pencere kapanmasın
      return close();
    }
    if (e.key === "Tab") return setOpen(false);
    const all = Array.from(e.currentTarget.querySelectorAll("button"));
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: (i + 1) % all.length, ArrowUp: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    all[next].focus();
  }

  return (
    <div ref={rootRef} className="relative">
      <IconButton type="button" variant="secondary" label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Ellipsis />
      </IconButton>
      {open && (
        <div
          ref={listRef}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          className="absolute right-0 top-full z-50 mt-1.5 w-max min-w-52 max-w-[calc(100vw-2rem)] origin-top-right animate-pop-in rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => { close(); item.onSelect(); }}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-ink transition-colors hover:bg-subtle desk:min-h-9 [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-muted"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
