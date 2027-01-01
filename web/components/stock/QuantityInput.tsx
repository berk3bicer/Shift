"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { parseQuantity } from "@/lib/stock";

/** Miktar kutusu: sağda birimi yazar, virgüllü sayı alır, okunamayan değerde kırmızıya döner. */
export default function QuantityInput({ unit, value, onValue, className, label, ...props }: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  unit: string;
  value: string;
  onValue: (text: string) => void;
  label?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Input
        inputMode="decimal"
        autoComplete="off"
        maxLength={10}
        aria-label={label}
        aria-invalid={Number.isNaN(parseQuantity(value)) || undefined}
        className="pr-16! text-right tabular-nums"
        value={value}
        onChange={(e) => onValue(e.target.value)}
        {...props}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex w-16 items-center justify-start truncate pl-2 text-[13px] text-muted">{unit}</span>
    </div>
  );
}
