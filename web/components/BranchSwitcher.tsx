"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Store } from "lucide-react";
import type { BranchDto } from "@/lib/types";
import { BRANCH_COOKIE } from "@/lib/branchCookie";
import { cn } from "@/lib/cn";

// Seçimi 1 yıllık cookie'ye yazar (modül düzeyinde: bileşen gövdesinde global mutasyon yok).
function rememberBranch(id: string) {
  document.cookie = `${BRANCH_COOKIE}=${id}; path=/; max-age=31536000`;
}

// Şube seçici: kenar menünün tepesindeki "çalışma alanı" kartı, telefonda üst şeritteki ad. Seçimi cookie'ye
// yazar (1 yıl) + sayfayı yeniler → tüm server component'ler yeni şubeyle render olur.
// Tek şube varsa etkileşimsiz kart (ok yok).
export default function BranchSwitcher({
  branches,
  currentId,
  compact = false,
}: {
  branches: BranchDto[];
  currentId: string;
  /** Telefondaki üst şerit: çerçevesiz, yalnız şubenin adı. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const current = branches.find((b) => b.id === currentId) ?? branches[0];
  const multiple = branches.length > 1;

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus(); // odak tetikleyiciye dönsün
      }
    }
    // Açılınca klavye kullanıcısı listeye, seçili şubenin üstüne düşsün.
    listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(id: string) {
    setOpen(false);
    triggerRef.current?.focus();
    if (id === current?.id) return;
    rememberBranch(id);
    router.refresh();
  }

  const face = compact ? (
    <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{current?.name ?? "—"}</span>
  ) : (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-ink">
        <Store aria-hidden="true" className="size-4" strokeWidth={1.85} />
      </span>
      <span className="min-w-0 flex-1 text-left leading-tight rail:hidden">
        <span className="block text-[11px] font-medium text-muted">Şube</span>
        <span className="block truncate text-sm font-semibold text-ink">{current?.name ?? "—"}</span>
      </span>
    </>
  );

  // ↑/↓ seçenekler arasında, Home/End uçlara.
  function onListKey(e: ReactKeyboardEvent<HTMLUListElement>) {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | null = null;
    if (e.key === "ArrowDown") next = i < 0 || i === items.length - 1 ? 0 : i + 1;
    else if (e.key === "ArrowUp") next = i <= 0 ? items.length - 1 : i - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next === null) return;
    e.preventDefault();
    items[next]?.focus();
  }

  const box = compact
    ? "flex h-10 max-w-full items-center gap-1 rounded-lg px-1.5"
    : "flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2 py-1.5 shadow-xs rail:justify-center rail:px-0";

  if (!multiple) return <div title={current?.name} className={box}>{face}</div>;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Şube: ${current?.name ?? ""}, değiştir`}
        title={current?.name}
        className={cn(box, "transition-colors", compact ? "active:bg-ink/[0.05]" : "hover:border-line-strong")}
      >
        {face}
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-faint rail:hidden" />
      </button>
      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-label="Şubeler"
          onKeyDown={onListKey}
          className="absolute inset-x-0 top-full z-50 mt-1.5 min-w-56 animate-pop-in rounded-lg border border-line bg-surface p-1 shadow-float"
        >
          {branches.map((b) => {
            const selected = b.id === current?.id;
            return (
              <li key={b.id} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => choose(b.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left touch:min-h-11 text-sm transition-colors hover:bg-subtle",
                    selected ? "font-medium text-ink" : "text-ink-soft",
                  )}
                >
                  <span className="truncate">{b.name}</span>
                  {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-ink" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
