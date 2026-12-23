import { Skeleton } from "@/components/ui/Spinner";

// Ana sayfanın kendi iskeleti: solda gün, sağda bekleyenler. Ortak iskeletteki sayı kutuları bu sayfada yok.
const ROWS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5", "w-1/2", "w-2/3"];

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Sayfa yükleniyor" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-14 w-full sm:h-10 desk:h-9 sm:w-[40rem] sm:max-w-full" />
      </div>
      <div className="space-y-6 xl:grid xl:grid-cols-[minmax(0,1fr)_20.5rem] xl:items-start xl:gap-6 xl:space-y-0">
        <div className="space-y-5 rounded-xl border border-line bg-surface p-5 shadow-card xl:order-1">
          <Skeleton className="h-4 w-32" />
          {ROWS.slice(0, 3).map((w) => <Skeleton key={w} className={`h-4 ${w}`} />)}
        </div>
        <div className="space-y-5 rounded-xl border border-line bg-surface p-5 shadow-card">
          <Skeleton className="h-6 w-56 max-w-full" />
          {ROWS.map((w, i) => <Skeleton key={i} className={`h-3 ${w}`} />)}
        </div>
      </div>
    </div>
  );
}
