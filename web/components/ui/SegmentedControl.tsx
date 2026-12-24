"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Filtre / görünüm seçici (ör. Bekleyen · Onaylanan · Tümü). Sayfa içi sekme gibi
// davranır; seçenek sayısı 2–5 arası olsun. İstemci bileşeninde kullan (onChange).
export type SegmentOption<T extends string | number> = {
  value: T;
  label: ReactNode;
  /** Seçeneğin yanında küçük sayı (ör. bekleyen talep adedi); 0 yazılmaz. */
  count?: number;
};

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Ekran okuyucu için grup adı (ör. "Durum filtresi"). */
  label: string;
  className?: string;
}) {
  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));

  // Kayan seçim kutusu: seçili seçeneğin konumu ölçülür, beyaz kutu oraya transform ile kayar.
  // İlk ölçümde geçiş yok (sayfa açılırken soldan kaymasın); sonrası 200ms ease-out.
  const groupRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number; animate: boolean } | null>(null);
  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    // Sığmayan sekmede devamı olan kenar solar, kaydırılabildiği belli olsun.
    const edges = () => {
      group.toggleAttribute("data-more-left", group.scrollLeft > 1);
      group.toggleAttribute("data-more-right", group.scrollLeft + group.clientWidth < group.scrollWidth - 1);
    };
    const measure = (animate: boolean) => {
      const el = group.querySelectorAll<HTMLButtonElement>('[role="radio"]')[activeIndex];
      if (el) {
        setPill({ x: el.offsetLeft, w: el.offsetWidth, animate });
        // Yarım görünen seçenek seçilince tamamı görünsün; yalnız bu şerit kayar, sayfa değil.
        const pad = 28;
        if (el.offsetLeft - pad < group.scrollLeft) group.scrollLeft = el.offsetLeft - pad;
        else if (el.offsetLeft + el.offsetWidth + pad > group.scrollLeft + group.clientWidth)
          group.scrollLeft = el.offsetLeft + el.offsetWidth + pad - group.clientWidth;
      }
      edges();
    };
    measure(pill !== null);
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(group);
    group.addEventListener("scroll", edges, { passive: true });
    return () => {
      ro.disconnect();
      group.removeEventListener("scroll", edges);
    };
    // pill bilerek bağımlılık değil: yalnız seçim/seçenek değişince ölçülür.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, options.length]);

  // Radyo grubu klavye düzeni: Tab gruba tek durak; ←/→ (↑/↓), Home/End seçimi taşır.
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next].value);
    const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios?.[next]?.focus();
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      className={cn("ui-fade-x relative inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-ink/[0.05] max-sm:w-full p-0.5 [scrollbar-width:none]", className)}
    >
      {pill && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-0 top-0.5 bottom-0.5 rounded-md bg-surface shadow-xs ring-1 ring-ink/5",
            pill.animate && "transition-[translate,width] duration-200 ease-[var(--ease-out)] motion-reduce:transition-none",
          )}
          style={{ translate: `${pill.x}px 0`, width: pill.w }}
        />
      )}
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={i === activeIndex ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative inline-flex h-10 desk:h-7 shrink-0 items-center justify-center max-sm:grow gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors",
              // Kutu ölçülmeden (ilk SSR karesi) seçili seçenek kendi zeminini taşır; sonra kayan kutu devralır.
              active ? cn("text-ink", !pill && "bg-surface shadow-xs ring-1 ring-ink/5") : "text-muted hover:text-ink",
            )}
          >
            {o.label}
            {!!o.count && (
              <span
                className={cn(
                  "min-w-[1.125rem] rounded px-1 text-center text-[11px] tabular-nums",
                  active ? "bg-subtle text-ink-soft" : "text-faint",
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
