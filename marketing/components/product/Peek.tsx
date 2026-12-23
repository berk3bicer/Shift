import type { ReactNode } from "react";
import clsx from "clsx";
import PanelFrame, { type NavLabel } from "./PanelFrame";

// Dar ekranda panelin üst kısmı: sabit yükseklikte, altı kartın kenarından taşar ve yumuşak biter.
// Yazı ortasından kesilmiş görünmesin diye `max-h` + `overflow` yerine bu kullanılır.
export default function Peek({ active, className, children }: { active: NavLabel; className?: string; children: ReactNode }) {
  return (
    <div className={clsx("relative overflow-clip rounded-t-2xl", className)}>
      <PanelFrame active={active} className="min-h-full rounded-b-none! bg-[#faf8f5]!">
        {children}
      </PanelFrame>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-[#faf8f5] to-transparent" />
    </div>
  );
}
