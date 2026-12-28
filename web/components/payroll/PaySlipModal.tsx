"use client";

import { LockOpen, Plus, Printer } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { PayItemDto } from "@/lib/types";
import { PayStatus } from "@/lib/types";
import type { Slip } from "@/lib/payroll";
import { Alert, Button, ButtonLink, Modal, ModalBody, ModalFooter } from "@/components/ui";
import PaySlip from "@/components/pay/PaySlip";
import PayItemModal from "@/components/pay/PayItemModal";
import CancelPayItemModal from "@/components/pay/CancelPayItemModal";

const NOTE = "Vergi ve SGK hesaba katılmadı.";

export default function PaySlipModal({
  slip,
  month,
  monthLabel,
  status,
  canEdit,
  unlocking,
  error,
  onUnlock,
  onChanged,
  onClose,
}: {
  slip: Slip;
  month: string; // yyyy-MM
  monthLabel: string;
  status: ReactNode;
  /** Sahip: kalem ekler, iptal eder, kilit açar. */
  canEdit: boolean;
  unlocking: boolean;
  error: string | null;
  onUnlock: (() => void) | null;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<PayItemDto | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const changed = (text: string) => {
    setAdding(false);
    setCancelling(null);
    setSuccess(text);
    onChanged();
  };
  const items = slip.items.filter((i) => i.status === PayStatus.Active);

  return (
    <>
      <Modal title={slip.name} description={`${monthLabel} hesap pusulası`} onClose={onClose}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {success && <Alert tone="success">{success}</Alert>}
          <div>{status}</div>
          {slip.gross === null && (
            <Alert tone="warning">Saat ücreti girilmediği ya da dönem hesaplanamadığı için brüt ve ödenecek yazılamıyor.</Alert>
          )}
          <PaySlip
            viewer="manager"
            lines={slip.lines}
            gross={slip.gross}
            items={items}
            payable={slip.payable}
            paidLeaveDays={slip.paidLeaveDays}
            note={NOTE}
            onCancel={canEdit && !slip.locked ? setCancelling : undefined}
          />
          {canEdit && slip.locked && <p className="text-[13px] text-muted">Ay kapandı. Kalem eklemek ya da iptal etmek için önce ayı yeniden aç.</p>}
        </ModalBody>
        <ModalFooter className="sm:flex-wrap">
          {canEdit && onUnlock && (
            <Button type="button" variant="secondary" leftIcon={<LockOpen />} loading={unlocking} onClick={onUnlock} className="sm:mr-auto">
              Ayı yeniden aç
            </Button>
          )}
          <ButtonLink href={`/payroll/yazdir?month=${month}&kisi=${slip.userId}`} variant="secondary" leftIcon={<Printer />}>Yazdır</ButtonLink>
          {canEdit && !slip.locked && (
            <Button type="button" leftIcon={<Plus />} onClick={() => { setSuccess(null); setAdding(true); }}>Kalem ekle</Button>
          )}
        </ModalFooter>
      </Modal>
      {adding && (
        <PayItemModal people={[{ id: slip.userId, name: slip.name }]} userId={slip.userId} month={month} onClose={() => setAdding(false)} onSaved={changed} />
      )}
      {cancelling && <CancelPayItemModal item={cancelling} name={slip.name} onClose={() => setCancelling(null)} onDone={changed} />}
    </>
  );
}
