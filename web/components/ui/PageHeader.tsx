import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Her yönetici sayfasının başı: tek h1 + bir cümlelik açıklama + sağda eylemler.
// Başlık kısa ve Türkçe (parantez içinde İngilizce karşılık YOK). Açıklama "ne
// yapılır" söyler. Sayfanın birincil eylemi actions'ta tek primary Button olur.
// Telefonda başlık ve eylem yan yana durur, sığmayan alta iner. Açıklama orada yazılmaz:
// sayfanın ne işe yaradığını alt çubuktaki adı söyler, yer içeriğe kalır. Telefonda da
// bilinmesi gereken bir kural varsa (ör. giriş yalnız QR ile) `keepDescription` ver.
export function PageHeader({
  title,
  description,
  actions,
  className,
  children,
  keepDescription = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  keepDescription?: boolean;
  /** Başlığın altına (ör. filtre çubuğu, sekmeler). */
  children?: ReactNode;
}) {
  return (
    <header className={cn("mb-5 sm:mb-7", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 sm:items-start sm:gap-4">
        {/* Eylemler sığmazsa alt satıra iner, başlığın üstüne binmez. */}
        <div className="min-w-0 sm:flex-1 sm:basis-48 sm:pt-0.5">
          <h1 className="text-title text-ink">{title}</h1>
          {description && <p className={cn("mt-1 max-w-2xl text-sm text-muted", !keepDescription && "max-sm:sr-only")}>{description}</p>}
        </div>
        {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 max-sm:has-data-fill:w-full">{actions}</div>}
      </div>
      {children && <div className="mt-4 sm:mt-5">{children}</div>}
    </header>
  );
}
