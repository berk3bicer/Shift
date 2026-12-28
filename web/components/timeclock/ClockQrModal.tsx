"use client";

import { useCallback } from "react";
import Link from "next/link";
import { ChevronRight, MonitorSmartphone } from "lucide-react";
import { fetchClockQr, ApiClientError } from "@/lib/api-client";
import { useClockQr } from "@/lib/use-clock-qr";
import { Alert, Modal, ModalBody, Spinner } from "@/components/ui";
import ClockCode from "./ClockCode";

// Şubenin dönen giriş-çıkış QR'ı, yöneticinin kendi cihazında. Kod her ~10 sn'de değişir; ekran
// görüntüsüyle uzaktan giriş yapılamaz. İçerik: panelin /qr adresi + şube + imzalı kod → personel
// uygulamadan (ClockScanner) ya da telefon kamerasıyla okutur. Sürekli açık duracak cihaz Şube Ekranı
// sayfasından kurulur (canSetUp: puantaj düzeltebilen).
export default function ClockQrModal({
  branchId,
  branchName,
  canSetUp,
  onClose,
}: {
  branchId: string;
  branchName: string;
  canSetUp: boolean;
  onClose: () => void;
}) {
  const load = useCallback(async () => ({ ...(await fetchClockQr(branchId)), branchId }), [branchId]);
  const { code, image, error } = useClockQr(load);

  return (
    <Modal
      title="Giriş, çıkış ve mola kodu"
      description={`${branchName}. Personel uygulamada Giriş / Çıkış ekranından ya da telefon kamerasıyla okutur; kod 10 saniyede bir değişir.`}
      onClose={onClose}
      size="md"
    >
      <ModalBody>
        {!!error && <Alert tone="danger">{error instanceof ApiClientError ? error.message : "QR kodu yenilenemedi."}</Alert>}
        <div className="overflow-hidden rounded-xl border border-line bg-canvas">
          <div className="mx-auto max-w-[22rem] p-7">
            <ClockCode image={image} className="bg-canvas">
              <Spinner />
            </ClockCode>
          </div>
          {/* Kodun kalan ömrü: dolunca yeni kod iner. */}
          <div aria-hidden="true" className="h-1.5 bg-line">
            {code && image && (
              <span key={image} className="ui-block-fill block h-full bg-accent" style={{ animationDelay: `${(code.secondsLeft - code.stepSeconds) * 1000}ms` }} />
            )}
          </div>
        </div>
        {canSetUp && (
          <Link
            href="/sube-ekrani"
            className="group flex w-full items-center gap-3.5 rounded-xl border border-line-strong p-3 text-left transition-[background-color,border-color,scale] duration-150 ease-out hover:border-line-hover hover:bg-subtle active:scale-[0.99] motion-reduce:active:scale-100"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-espresso text-foam">
              <MonitorSmartphone aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">Şube Ekranı</span>
              <span className="block text-[13px] leading-[1.125rem] text-muted">Bu kodu şubedeki bir cihazda hep açık tut, senin telefonun gerekmesin.</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
          </Link>
        )}
      </ModalBody>
    </Modal>
  );
}
