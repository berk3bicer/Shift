import { WifiOff } from "lucide-react";
import ShiftleMark from "@/components/brand/ShiftleMark";

// Çevrimdışı fallback — service worker, ağ yokken ve sayfa cache'te de yoksa bunu gösterir.
// Auth grubu DIŞINDA (kök layout) → oturum gerektirmez, offline'da güvenle açılır.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-canvas px-6 py-16 text-center">
      <ShiftleMark className="mb-8 size-10" />
      <p className="mb-2 flex items-center gap-1.5 text-label uppercase text-faint">
        <WifiOff className="size-3.5" aria-hidden="true" />
        Bağlantı yok
      </p>
      <h1 className="text-title text-ink">Çevrimdışısın</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        İnternet bağlantısı yok. Daha önce açtığın sayfalar çevrimdışı görüntülenebilir; yeni veri için bağlantını kontrol et.
      </p>
    </main>
  );
}
