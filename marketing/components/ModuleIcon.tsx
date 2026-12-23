import { ArrowRightLeft, CalendarDays, ChartColumn, Clock, FileCheck, GraduationCap, HeartHandshake, KanbanSquare, Package, SprayCan, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  ArrowRightLeft, CalendarDays, ChartColumn, Clock, FileCheck, GraduationCap, HeartHandshake, KanbanSquare, Package, SprayCan,
};

export default function ModuleIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? CalendarDays;
  return <Icon aria-hidden="true" strokeWidth={1.75} className={className} />;
}
