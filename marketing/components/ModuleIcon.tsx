import { ArrowRightLeft, CalendarDays, ChartColumn, Clock, FileCheck, GraduationCap, HeartHandshake, KanbanSquare, Package, Palmtree, SprayCan, Wallet, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  ArrowRightLeft, CalendarDays, ChartColumn, Clock, FileCheck, GraduationCap, HeartHandshake, KanbanSquare, Package, Palmtree, SprayCan, Wallet,
};

export default function ModuleIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? CalendarDays;
  return <Icon aria-hidden="true" strokeWidth={1.75} className={className} />;
}
