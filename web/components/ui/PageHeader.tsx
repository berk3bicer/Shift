import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Her yönetici sayfasının başı: tek h1 + bir cümlelik açıklama + sağda eylemler.
// Başlık kısa ve Türkçe (parantez içinde İngilizce karşılık YOK). Açıklama "ne
// yapılır" söyler. Sayfanın birincil eylemi actions'ta tek primary Button olur.
export function PageHeader({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** Başlığın altına (ör. filtre çubuğu, sekmeler). */
  children?: ReactNode;
}) {
  return (
    <header className={cn("mb-6 sm:mb-7", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        {/* Eylemler sığmazsa alt satıra iner, başlığın üstüne binmez. */}
        <div className="min-w-0 sm:flex-1 sm:basis-48 sm:pt-0.5">
          <h1 className="text-title text-ink">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </header>
  );
}
