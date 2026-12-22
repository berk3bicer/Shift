"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clock, House, ListTodo, Palmtree, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

// Personel alt sekme çubuğu (mobil uygulama hissi). Eskiden her alt sayfada ayrı
// "← Bugün" bağlantısı vardı; artık 5 ana yer her an bir dokunuş uzakta.
// Vardiya Havuzu (/today/pool) "Vardiyalar" sekmesinin altında sayılır.
type Tab = { href: string; label: string; icon: LucideIcon; match: (p: string) => boolean };

const under = (prefix: string) => (p: string) => p === prefix || p.startsWith(`${prefix}/`);

const TABS: Tab[] = [
  { href: "/today", label: "Bugün", icon: House, match: (p) => p === "/today" },
  {
    href: "/today/shifts",
    label: "Vardiyalar",
    icon: CalendarDays,
    match: (p) => under("/today/shifts")(p) || under("/today/pool")(p),
  },
  { href: "/today/clock", label: "Giriş/Çıkış", icon: Clock, match: under("/today/clock") },
  { href: "/today/tasks", label: "Görevler", icon: ListTodo, match: under("/today/tasks") },
  { href: "/today/timeoff", label: "İzin", icon: Palmtree, match: (p) => under("/today/timeoff")(p) || under("/today/availability")(p) },
];

export function StaffTabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Personel menüsü"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((t) => {
          const active = t.match(pathname);
          const Icon = t.icon;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className="relative flex h-16 flex-col items-center justify-center gap-1 transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100"
              >
                {active && (
                  <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 animate-dot-in rounded-full bg-accent" />
                )}
                <Icon
                  aria-hidden="true"
                  strokeWidth={active ? 2.1 : 1.8}
                  className={cn("size-[22px]", active ? "text-ink" : "text-faint")}
                />
                <span className={cn("text-[11px] font-medium", active ? "text-ink" : "text-muted")}>
                  {t.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
