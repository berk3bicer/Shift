"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import { Button, Card, IconButton, Modal, ModalBody } from "@/components/ui";
import { installWay, promptInstall, snoozeInstall, subscribeInstall, type InstallWay } from "@/lib/pwa";

// "Ana ekrana ekle" kartı (yalnız telefon/tablet, yalnız kurulu değilken). Android'de tarayıcının
// kurulum penceresini açar; iPhone'da böyle bir pencere yok, adımlar gösterilir.
// Kapatılınca 30 gün çıkmaz.
export default function InstallCard() {
  const way = useSyncExternalStore<InstallWay>(subscribeInstall, installWay, () => "none");
  const [stepsOpen, setStepsOpen] = useState(false);
  if (way === "none") return null;

  return (
    <Card className="flex animate-rise-in items-center gap-3 py-3 pl-4 pr-2 print:hidden">
      <ShiftleMark className="size-9 shrink-0" />
      <p className="min-w-0 flex-1 text-sm font-medium leading-5 text-ink">Shiftle’yi ana ekranına ekle</p>
      {way === "prompt" ? (
        <Button type="button" variant="secondary" size="sm" leftIcon={<Download />} onClick={promptInstall}>
          Yükle
        </Button>
      ) : (
        <Button type="button" variant="secondary" size="sm" onClick={() => setStepsOpen(true)}>
          Nasıl?
        </Button>
      )}
      <IconButton label="Şimdi değil" type="button" onClick={snoozeInstall}>
        <X />
      </IconButton>

      {stepsOpen && (
        <Modal title="Shiftle’yi ana ekranına ekle" size="sm" onClose={() => setStepsOpen(false)}>
          <ModalBody>
            <ol className="space-y-5">
              <Step n={1} text="Safari’nin menüsünü aç, Paylaş’a dokun. Menü adres çubuğundadır; eski iPhone’larda Paylaş ekranın altında durur.">
                <MenuRow icon={<Share />}>Paylaş</MenuRow>
              </Step>
              <Step n={2} text="Alt sıradaki Daha Fazla’ya dokun, Ana Ekrana Ekle’yi seç. Daha Fazla yoksa listeyi aşağı kaydır.">
                <MenuRow icon={<SquarePlus />}>Ana Ekrana Ekle</MenuRow>
              </Step>
              <Step n={3} text="Sağ üstteki Ekle’ye dokun. Simge ana ekranına gelir, bir kez giriş yapman yeter.">
                <span className="flex w-16 flex-col items-center gap-1">
                  <ShiftleMark className="size-12" />
                  <span className="text-xs text-ink">Shiftle</span>
                </span>
              </Step>
            </ol>
          </ModalBody>
        </Modal>
      )}
    </Card>
  );
}

function Step({ n, text, children }: { n: number; text: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="w-4 shrink-0 text-sm font-semibold leading-5 text-ink tabular-nums">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        <p className="text-sm leading-5 text-ink-soft">{text}</p>
        <div aria-hidden="true">{children}</div>
      </div>
    </li>
  );
}

// iPhone menüsündeki satırın benzeri: aranacak simge ve yazı bir arada görünsün.
function MenuRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex h-11 w-full max-w-60 items-center gap-3 rounded-xl bg-subtle px-3.5 text-[15px] text-ink [&_svg]:size-5">
      {icon}
      {children}
    </span>
  );
}
