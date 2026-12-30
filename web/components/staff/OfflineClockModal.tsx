"use client";

import { useState } from "react";
import { atWallClock } from "@/lib/date";
import { keepClock } from "@/lib/offline-clock";
import type { ClockQrCode } from "@/lib/clock-qr";
import { Alert, Button, Modal, ModalBody } from "@/components/ui";
import RollingClock from "@/components/timeclock/RollingClock";

export interface OfflineDraft {
  at: number;
  code: ClockQrCode | null;
}

// İnternet yokken giriş mi çıkış mı kişi söyler: ekrandaki durum eski olabilir, tahmin edilmez.
export default function OfflineClockModal({ draft, userId, branchId, onClose }: { draft: OfflineDraft; userId: string; branchId: string; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);

  function save(leaving: boolean) {
    const problem = keepClock({ userId, branchId, leaving, at: draft.at, code: draft.code });
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <Modal title="Giriş mi, çıkış mı?" onClose={onClose} size="sm">
      <ModalBody>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-col items-center rounded-xl bg-espresso px-4 pb-4 pt-1 text-center text-foam">
          <RollingClock time={atWallClock(draft.at)} className="text-[3.25rem]" />
          <p className="text-balance text-[13px] text-latte">
            {draft.code ? "Kod okundu. " : ""}Bu saat telefonda bekler, internet gelince yöneticinin onayına gider.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="success" size="lg" onClick={() => save(false)}>Giriş yap</Button>
          <Button type="button" size="lg" onClick={() => save(true)}>Çıkış yap</Button>
        </div>
      </ModalBody>
    </Modal>
  );
}
