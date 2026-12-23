import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

// Veri tablosu. Bir Card içine koy (Card'a overflow-hidden ver). Başlıklar sade
// (küçük, cümle düzeni — BÜYÜK HARF değil); rakam sütunlarında align="right" →
// sağa yaslı + tabular-nums. Dar ekranda yatay kaydırılır.
export function Table({ className, children, ...props }: ComponentProps<"table">) {
  return (
    // relative: sr-only başlıklar kaydırılan alanın dışına taşıp sayfayı genişletmesin.
    <div className="relative w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function THead({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("border-b border-line bg-subtle/50", className)} {...props} />;
}

export function TBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("divide-y divide-line", className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("group/row transition-colors hover:bg-subtle/50", className)} {...props} />;
}

type Align = "left" | "right" | "center";
const ALIGN: Record<Align, string> = { left: "text-left", right: "text-right", center: "text-center" };

export function TH({ className, align = "left", ...props }: ComponentProps<"th"> & { align?: Align }) {
  return (
    <th
      scope="col"
      className={cn(
        "h-9 whitespace-nowrap px-4 text-xs font-medium text-muted first:pl-5 last:pr-5",
        ALIGN[align],
        className,
      )}
      {...props}
    />
  );
}

export function TD({ className, align = "left", ...props }: ComponentProps<"td"> & { align?: Align }) {
  return (
    <td
      className={cn(
        "px-4 py-3 align-middle first:pl-5 last:pr-5",
        ALIGN[align],
        align === "right" && "tabular-nums",
        className,
      )}
      {...props}
    />
  );
}
