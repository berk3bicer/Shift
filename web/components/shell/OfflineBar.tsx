"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { Alert } from "@/components/ui/Alert";
import { formatInstant } from "@/lib/date";
import { onBackOnline, savedCopyTime, subscribeOnline } from "@/lib/pwa";

// Bağlantı yokken (ya da sunucuya ulaşılamadığı için saklanan kopya açıldıysa) ekrandaki
// bilginin eski olabileceğini söyler; bağlantı gelince sayfayı kendiliğinden tazeler.
const snapshot = () => {
  const saved = savedCopyTime();
  return saved ? `saved:${saved}` : navigator.onLine ? "" : "offline";
};

export default function OfflineBar({ staff = false }: { staff?: boolean }) {
  const router = useRouter();
  const state = useSyncExternalStore(subscribeOnline, snapshot, () => "");
  const saved = state.startsWith("saved:") ? Number(state.slice(6)) : null;

  useEffect(
    () =>
      onBackOnline(() => {
        // Saklanan kopya eski bir sürümden kalmış olabilir: tam yenilenir. Açık sayfa yalnız verisini tazeler.
        if (savedCopyTime()) window.location.reload();
        else router.refresh();
      }),
    [router],
  );

  if (!state) return null;
  return (
    <Alert tone="warning" title="Çevrimdışısın" className="mb-6 print:hidden">
      <p>
        {saved
          ? `Bu sayfa ${formatInstant(new Date(saved).toISOString())} kaydından açıldı, sonrasında değişmiş olabilir.`
          : staff
            ? "Ekrandaki bilgi eski olabilir. Bağlantı gelene kadar yalnız giriş ve çıkış yazabilirsin."
            : "Ekrandaki bilgi eski olabilir. Yaptığın işlemler bağlantı gelene kadar kaydedilmez."}
      </p>
      {/* Düz bağlantı kopmasında gerek yok: bağlantı gelince kendiliğinden tazelenir. */}
      {saved && (
        <Button type="button" variant="secondary" size="sm" className="mt-2.5" onClick={() => window.location.reload()}>
          Tekrar dene
        </Button>
      )}
    </Alert>
  );
}
