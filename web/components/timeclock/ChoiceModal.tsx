"use client";

import { ScanQrCode } from "lucide-react";
import { Alert, Button, Modal, ModalBody } from "@/components/ui";
import { isExpiredScan } from "@/lib/clock-state";
import { ChoiceButtons } from "./ClockButtons";
import type { useClockActions } from "./useClockActions";

/** Uygulama içi okutucudan sonra: hiçbir şey yazılmadı, kişi seçer. */
export default function ChoiceModal({ clock, onRescan }: { clock: ReturnType<typeof useClockActions>; onRescan: () => void }) {
  const expired = isExpiredScan(clock.error);
  return (
    <Modal title="Ne yapmak istiyorsun?" description="Henüz kaydedilmedi. Birini seç." onClose={clock.dropChoice} dismissible={!clock.busy} size="sm">
      <ModalBody>
        {clock.error && <Alert tone="danger">{clock.error}</Alert>}
        {expired ? (
          <Button type="button" size="lg" fullWidth leftIcon={<ScanQrCode />} onClick={() => { clock.discardChoice(); onRescan(); }}>
            Kodu yeniden okut
          </Button>
        ) : (
          <ChoiceButtons
            types={clock.types}
            loading={clock.loading === "out" ? "out" : clock.loading === "break" ? clock.pickedType : null}
            busy={clock.busy}
            onChoose={clock.choose}
          />
        )}
      </ModalBody>
    </Modal>
  );
}
