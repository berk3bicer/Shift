"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { atWallClock } from "@/lib/date";
import { dropClock, parseClocks, readRaw, sendClocks, subscribeClocks, type OfflineClock } from "@/lib/offline-clock";
import { onBackOnline, savedCopyTime } from "@/lib/pwa";
import { Alert, Button, useConfirm } from "@/components/ui";

const RETRY_MS = 30_000; // telefon bağlı görünüp sunucuya ulaşamıyor olabilir

const what = (c: OfflineClock) => (c.leaving ? "çıkışın" : "girişin");

// Personel sayfalarının üstünde: telefonda bekleyen giriş çıkışlar. Bağlantı gelince kendisi gönderir.
export default function OfflineClockSync({ userId }: { userId: string }) {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribeClocks, readRaw, () => "[]");
  const clocks = parseClocks(raw, userId);
  const waiting = clocks.some((c) => !c.error);
  const [sent, setSent] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    if (!waiting) return;
    const send = async () => {
      if (!navigator.onLine) return;
      const done = await sendClocks(userId);
      // Son kayıt gidince bu etki kapanmış olur; haber yine de verilir.
      if (done.length === 0) return;
      setSent(done.map((c) => `${atWallClock(c.at)} ${what(c)}`).join(" ve "));
      if (savedCopyTime()) window.location.reload();
      else router.refresh();
    };
    void send();
    const timer = setInterval(send, RETRY_MS);
    const off = onBackOnline(send);
    return () => { clearInterval(timer); off(); };
  }, [waiting, userId, router]);

  async function remove(c: OfflineClock) {
    if (await confirm({ title: `${atWallClock(c.at)} ${what(c)} silinsin mi?`, description: "Yöneticine gitmez, saatlerine eklenmez.", confirmLabel: "Sil", tone: "danger" })) dropClock(c.id);
  }

  return (
    <>
      {confirmDialog}
      {sent && !waiting && <Alert tone="success" className="mb-6" onDismiss={() => setSent(null)}>{sent.charAt(0).toLocaleUpperCase("tr")}{sent.slice(1)} gönderildi.</Alert>}
      {clocks.map((c) => (
        <Alert key={c.id} tone={c.error ? "danger" : "warning"} className="mb-4" title={c.error ? `${atWallClock(c.at)} ${what(c)} kaydedilemedi` : `${atWallClock(c.at)} ${what(c)} telefonda bekliyor`}>
          <p>{c.error ? `${c.error} Yöneticine haber ver.` : "İnternet gelince uygulamayı aç, kendiliğinden gönderilir."}</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2.5" onClick={() => void remove(c)}>{c.error ? "Kaldır" : "Sil"}</Button>
        </Alert>
      ))}
    </>
  );
}
