"use client";

import { useWallClock } from "@/lib/use-wall-clock";
import { cn } from "@/lib/cn";
import { QrCode } from "lucide-react";
import RollingClock from "./RollingClock";

// Şube ekranının küçüğü (ClockScreen ile aynı düzen): kuran kişi cihazda ne göreceğini önceden görür.
export default function ScreenPreview({ branchName, className }: { branchName: string; className?: string }) {
  const now = useWallClock();
  return (
    <div aria-hidden="true" className={cn("flex aspect-[16/10] overflow-hidden rounded-xl border-[5px] border-ink bg-espresso text-foam shadow-raised", className)}>
      <div className="grid w-[46%] shrink-0 place-items-center bg-canvas">
        <QrCode strokeWidth={1.5} className="size-3/5 text-espresso" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
        <p className="truncate text-[11px] leading-4 text-latte">{branchName}</p>
        <div className="w-fit">
          <RollingClock time={now?.slice(11) ?? "00:00"} className={cn("text-[1.625rem]", !now && "invisible")} />
          <div className="flex gap-1">
            <span className="h-1 flex-1 rounded-[2px] bg-crema" />
            <span className="h-1 flex-1 rounded-[2px] bg-accent" />
            <span className="h-1 flex-1 rounded-[2px] bg-espresso-line" />
          </div>
        </div>
        <p className="text-[11px] font-medium leading-4">Telefonunla okut</p>
      </div>
    </div>
  );
}
