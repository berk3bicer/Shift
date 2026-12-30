"use client";

import { useState, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { Access } from "@/lib/roles";
import { footerNavFor, isActivePath, navFor, type NavItem, type StaffExtras } from "./nav";
import { useMenuOpen } from "./Shell";

type Tip = { label: string; left: number; top: number };

// Kenar menü listesi. Aktif sayfa: beyaz "kabarık" hap (yüzey + ince halka) — kenar
// menünün sıcak gri zemininden net ayrışır; renk değil kontrast ile vurgular.
// Menü dar şeritken yalnız simge kalır, adı yanında açılan ipucunda yazar.
function NavLink({ item, active, onTip }: { item: NavItem; active: boolean; onTip: (tip: Tip | null) => void }) {
  const Icon = item.icon;
  const menuOpen = useMenuOpen();
  const show = (e: SyntheticEvent<HTMLElement>) => {
    if (menuOpen) return;
    const box = e.currentTarget.getBoundingClientRect();
    onTip({ label: item.label, left: box.right + 10, top: box.top + box.height / 2 });
  };
  const hide = () => onTip(null);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && show(e)}
      onPointerLeave={hide}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(e)}
      onBlur={hide}
      onClick={hide}
      className={cn(
        "group flex h-9 [@media(max-height:1010px)]:h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors touch:h-10! rail:justify-center rail:px-0",
        active
          ? "bg-surface text-ink shadow-xs ring-1 ring-ink/[0.07]"
          : "text-ink-soft hover:bg-ink/[0.045] hover:text-ink",
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn("size-[17px] shrink-0 transition-colors rail:size-[18px]", active ? "text-accent-ink" : "text-faint group-hover:text-ink-soft")}
      />
      <span className="truncate rail:sr-only">{item.label}</span>
    </Link>
  );
}

export function SidebarNav({ me, staff }: { me: Access; staff?: StaffExtras }) {
  const pathname = usePathname();
  const [tip, setTip] = useState<Tip | null>(null);
  return (
    <div className="flex min-h-full flex-col">
      <nav aria-label="Ana menü" className="space-y-5 [@media(max-height:1010px)]:space-y-3 rail:space-y-2!">
        {navFor(me, staff).map((group, i) => (
          <div key={group.label ?? i} className={cn(i > 0 && "rail:border-t rail:border-line rail:pt-2")}>
            {group.label && (
              <p className="mb-1 px-2.5 text-xs text-muted rail:hidden">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} active={isActivePath(pathname, item.href, item.exact)} onTip={setTip} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-auto space-y-0.5 pt-6 [@media(max-height:1010px)]:pt-3">
        {footerNavFor(me, staff).map((item) => (
          <NavLink key={item.href} item={item} active={isActivePath(pathname, item.href, item.exact)} onTip={setTip} />
        ))}
      </div>
      {/* Liste kaydığı için ipucu listenin içinde kesilirdi, sayfanın köküne çizilir. */}
      {tip &&
        createPortal(
          <span
            aria-hidden="true"
            style={{ left: tip.left, top: tip.top }}
            className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary shadow-float"
          >
            {tip.label}
          </span>,
          document.body,
        )}
    </div>
  );
}
