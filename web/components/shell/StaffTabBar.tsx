"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clock, House, ListTodo, Palmtree, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { TabFace, TAB_BAR, TAB_ITEM } from "./TabItem";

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
    <nav aria-label="Personel menüsü" className={cn(TAB_BAR, "print:hidden panel:hidden")}>
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={TAB_ITEM}>
                <TabFace icon={t.icon} label={t.label} active={active} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
