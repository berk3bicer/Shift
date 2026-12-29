"use client";

import { useState, useSyncExternalStore } from "react";
import { BellRing, X } from "lucide-react";
import { Button, Card, IconButton } from "@/components/ui";
import PushConsentDialog from "@/components/legal/PushConsentDialog";
import { pushOffered, snoozePush, subscribePushState } from "@/lib/push-client";

// "Telefon bildirimini aç" kartı: izin verilmeden telefona hiçbir bildirim gitmez, zilin içindeki
// satır ise görülmüyor. Yalnız telefonda ve bildirim kapalıyken çıkar; kapatılınca 30 gün susar.
export default function PushCard() {
  const offered = useSyncExternalStore(subscribePushState, pushOffered, () => false);
  const [dialog, setDialog] = useState(false);
  if (!offered) return null;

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
      <Button type="button" size="lg" fullWidth onClick={() => setDialog(true)}>
        Bildirimleri aç
      </Button>
      <p className="text-xs leading-4 text-muted">
        Açmadan önce kısa bir açık rıza metni okuyup onaylarsın. İstemezsen bildirimleri uygulamanın içinde görürsün.
      </p>
      {dialog && <PushConsentDialog onClose={() => setDialog(false)} />}
    </Card>
  );
}
