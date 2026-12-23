"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { Access } from "@/lib/roles";
import { footerNavFor, isActivePath, navFor, type NavItem } from "./nav";

// Kenar menü listesi. Aktif sayfa: beyaz "kabarık" hap (yüzey + ince halka) — kenar
// menünün sıcak gri zemininden net ayrışır; renk değil kontrast ile vurgular.
function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-9 [@media(max-height:1010px)]:h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors",
        active
          ? "bg-surface text-ink shadow-xs ring-1 ring-ink/[0.07]"
          : "text-ink-soft hover:bg-ink/[0.045] hover:text-ink",
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn("size-[17px] shrink-0 transition-colors", active ? "text-ink" : "text-faint group-hover:text-ink-soft")}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function SidebarNav({ me, onNavigate }: { me: Access; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-full flex-col">
      <nav aria-label="Ana menü" className="space-y-5 [@media(max-height:1010px)]:space-y-3">
        {navFor(me).map((group, i) => (
          <div key={group.label ?? i}>
            {group.label && (
              <p className="mb-1 px-2.5 text-xs text-muted">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} active={isActivePath(pathname, item.href)} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-auto space-y-0.5 pt-6 [@media(max-height:1010px)]:pt-3">
        {footerNavFor(me).map((item) => (
          <NavLink key={item.href} item={item} active={isActivePath(pathname, item.href)} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}
