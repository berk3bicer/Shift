"use client";

import { useState, useSyncExternalStore } from "react";
import { BellRing, X } from "lucide-react";
import { Alert, Button, Card, IconButton } from "@/components/ui";
import { MARKETING_URL } from "@/lib/config";
import { enablePush, pushOffered, snoozePush, subscribePushState } from "@/lib/push-client";

// "Telefon bildirimini aç" kartı: izin verilmeden telefona hiçbir bildirim gitmez, zilin içindeki
// satır ise görülmüyor. Yalnız telefonda ve bildirim kapalıyken çıkar; kapatılınca 30 gün susar.
export default function PushCard() {
  const offered = useSyncExternalStore(subscribePushState, pushOffered, () => false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!offered) return null;

  async function open() {
    setBusy(true);
    setFailed(false);
    try {
      await enablePush();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="animate-rise-in space-y-3 p-4 print:hidden">
      <div className="flex items-start gap-3">
        <BellRing aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-ink" strokeWidth={1.85} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-5 text-ink">Telefon bildirimlerini aç</p>
          <p className="mt-0.5 text-[13px] leading-5 text-muted">
            Görev, vardiya ve duyurular telefon kilitliyken de anında gelsin.
          </p>
        </div>
        <IconButton label="Şimdi değil" type="button" className="-mr-2 -mt-2" onClick={snoozePush}>
          <X />
        </IconButton>
      </div>
      <Button type="button" size="lg" fullWidth loading={busy} onClick={open}>
        Bildirimleri aç
      </Button>
      <p className="text-xs leading-4 text-muted">
        Açarsan bildirimlerin telefonunun yurt dışındaki bildirim servisinden geçmesine{" "}
        <a href={`${MARKETING_URL}/kvkk#bildirim-rizasi`} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
          açık rıza
        </a>{" "}
        verirsin.
      </p>
      {failed && <Alert tone="danger">Bildirim açılamadı. Bağlantını kontrol edip tekrar dene.</Alert>}
    </Card>
  );
}
