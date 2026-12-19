import { Skeleton } from "@/components/ui/Spinner";

// Personel ekranları arası geçiş iskeleti (alt sekme çubuğu yerinde kalır).
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Sayfa yükleniyor" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-3 h-8 w-44" />
        <Skeleton className="mt-5 h-11 w-full rounded-lg" />
      </div>
      <div className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-4">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
