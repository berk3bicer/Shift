"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconTile } from "@/components/ui";
import type { Access } from "@/lib/roles";
import { SearchButton } from "./CommandMenu";
import { isActivePath, phoneNavFor } from "./nav";
import { TabFace, TAB_BAR, TAB_ITEM } from "./TabItem";

// Telefonda yönetici gezinmesi: en çok açılan dört yer altta durur, kalan sayfalar "Menü"yle çubuğun
// üstünde açılır. Ekranı karartmaz ve kilitlemez: üstteki sayfa görünür, kayar ve tıklanır;
// başka yere dokunmak kapatmaz. Kapatan: Menü düğmesi, Esc ya da bir sayfa seçmek.
export function PhoneBar({ me, userCard }: { me: Access; userCard: ReactNode }) {
  const pathname = usePathname();
  // Hangi sayfada açıldıysa orada açık sayılır: geri tuşuyla da olsa sayfa değişince kapanır.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const { tabs, rest } = phoneNavFor(me);
  const elsewhere = !tabs.some((t) => isActivePath(pathname, t.href));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpenedOn(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="print:hidden sm:hidden">
      {/* Açıkken sayfanın altına pay eklenir, son satır menünün arkasında kalmaz. */}
      {open && <div aria-hidden="true" className="h-[min(27rem,56dvh)]" />}
      <div
        id="telefon-menu"
        inert={!open}
        className={cn(
          "fixed inset-x-0 bottom-(--bar) z-30 flex h-[min(27rem,56dvh)] flex-col rounded-t-2xl border-t border-line bg-sidebar shadow-[0_-12px_32px_-12px_rgb(28_23_19/0.18)]",
          "transition-[translate,visibility] duration-[240ms] ease-(--ease-drawer) motion-reduce:transition-none",
          !open && "invisible translate-y-full duration-[180ms]",
        )}
      >
        <nav aria-label="Bütün sayfalar" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 pb-5 pt-4">
          <SearchButton onPress={() => setOpenedOn(null)} />
          {rest.map((group, i) => (
            <div key={group.label ?? i}>
              {group.label && <p className="mb-2 px-1.5 text-[13px] font-semibold text-ink">{group.label}</p>}
              <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
                {group.items.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpenedOn(null)}
                        aria-current={active ? "page" : undefined}
                        className="group flex flex-col items-center gap-1.5 rounded-lg text-center"
                      >
                        <IconTile active={active}><item.icon /></IconTile>
                        <span className={cn("text-[11px] leading-[14px]", active ? "font-semibold text-ink" : "font-medium text-ink-soft")}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-line p-2">{userCard}</div>
      </div>

      <nav aria-label="Ana menü" className={TAB_BAR}>
        <ul className="grid auto-cols-fr grid-flow-col px-1">
          {tabs.map((t) => {
            const active = !open && isActivePath(pathname, t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} onClick={() => setOpenedOn(null)} aria-current={isActivePath(pathname, t.href) ? "page" : undefined} className={TAB_ITEM}>
                  <TabFace icon={t.icon} label={t.label} active={active} />
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpenedOn(open ? null : pathname)}
              aria-expanded={open}
              aria-controls="telefon-menu"
              className={TAB_ITEM}
            >
              <TabFace icon={open ? X : Menu} label={open ? "Kapat" : "Menü"} active={open || elsewhere} />
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
