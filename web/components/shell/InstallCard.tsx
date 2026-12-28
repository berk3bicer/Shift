"use client";

import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import { Button, Card, IconButton } from "@/components/ui";
import { installWay, promptInstall, snoozeInstall, subscribeInstall, type InstallWay } from "@/lib/pwa";
import InstallGuide from "./InstallGuide";

// "Ana ekrana ekle" kartı (yalnız telefon/tablet, yalnız kurulu değilken). Android'de tarayıcının
// ekleme penceresini açar; iPhone'da sayfanın açabildiği böyle bir pencere yok, en kısa yol gösterilir.
// Kapatılınca 30 gün çıkmaz.
export default function InstallCard() {
  const way = useSyncExternalStore<InstallWay>(subscribeInstall, installWay, () => "none");
  const [guideOpen, setGuideOpen] = useState(false);
  if (way === "none") return null;

  return (
    <Card className="animate-rise-in space-y-3 p-4 print:hidden">
      <div className="flex items-center gap-3">
        <ShiftleMark className="size-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-5 text-ink">Shiftle telefonunda dursun</p>
          <p className="text-[13px] leading-5 text-muted">Simgesine dokun, uygulama gibi açılsın.</p>
        </div>
        <IconButton label="Şimdi değil" type="button" className="-mr-2 -mt-2 self-start" onClick={snoozeInstall}>
          <X />
        </IconButton>
      </div>
      <Button type="button" size="lg" fullWidth onClick={way === "prompt" ? promptInstall : () => setGuideOpen(true)}>
        Ana ekrana ekle
      </Button>
      {guideOpen && way !== "prompt" && <InstallGuide way={way} onClose={() => setGuideOpen(false)} />}
    </Card>
  );
}
