import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

/** Tek yükleniyor göstergesi (butonlarda Button'ın `loading` prop'unu kullan). */
export function Spinner({ className, label = "Yükleniyor" }: { className?: string; label?: string }) {
  return (
    <LoaderCircle role="status" aria-label={label} className={cn("size-4 animate-spin text-muted", className)} />
  );
}

/** İçerik iskeleti (yüklenirken yer tutucu). Boyutu className ile ver: "h-4 w-32". */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-ink/[0.06]", className)} />;
}
