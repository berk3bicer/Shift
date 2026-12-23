import ShiftleMark from "@/components/brand/ShiftleMark";
import { RetryButton } from "./RetryButton";

// Çevrimdışı fallback — service worker, ağ yokken ve sayfa cache'te de yoksa bunu gösterir.
// Auth grubu DIŞINDA (kök layout) → oturum gerektirmez, offline'da güvenle açılır.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-canvas px-6 py-16 text-center">
      <ShiftleMark className="mb-8 size-10" />
      <h1 className="text-title text-ink">Çevrimdışısın</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        Bu sayfa bağlantı olmadan açılamıyor. Bağlantı gelince kendiliğinden açılır.
      </p>
      <RetryButton />
    </main>
  );
}
