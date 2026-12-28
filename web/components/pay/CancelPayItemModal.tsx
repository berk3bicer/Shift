"use client";

import { useState } from "react";
import { ApiClientError, cancelPayItem } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { PAY_KIND } from "@/lib/status";
import type { MyPayItemDto } from "@/lib/types";
import { Alert, Button, Modal, ModalBody, ModalFooter } from "@/components/ui";

// Kalem iptali. Taksitli kalemde "yalnız bu ay" mı "kalan bütün taksitler" mi diye sorulur.
export default function CancelPayItemModal({
  item,
  name,
  onClose,
  onDone,
}: {
  item: MyPayItemDto;
  name: string;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [busy, setBusy] = useState<"one" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const split = item.partCount > 1;

  async function cancel(wholeGroup: boolean) {
    if (busy) return;
    setBusy(wholeGroup ? "all" : "one");
    setError(null);
    try {
      const { cancelled, kept } = await cancelPayItem(item.id, wholeGroup);
      onDone(
        wholeGroup
          ? `${cancelled} taksit iptal edildi.${kept > 0 ? ` ${kept} taksit kapanmış ayda olduğu için kaldı.` : ""}`
          : "Kalem iptal edildi.",
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kalem iptal edilemedi.");
      setBusy(null);
    }
  }

  return (
    <Modal
      size="sm"
      title={split ? "Hangi taksitler iptal edilsin?" : "Kalem iptal edilsin mi?"}
      description={`${name}: ${item.title ?? PAY_KIND[item.kind].toLocaleLowerCase("tr-TR")}, ${formatMoney(item.amount)}${split ? ` (${item.partNo}/${item.partCount} taksit)` : ""}. Personele bildirim gider.`}
      onClose={onClose}
      dismissible={busy === null}
    >
      <ModalBody>{error && <Alert tone="danger">{error}</Alert>}</ModalBody>
      <ModalFooter className="sm:flex-wrap">
        <Button type="button" variant="secondary" data-autofocus onClick={onClose} disabled={busy !== null}>Vazgeç</Button>
        {split ? (
          <>
            <Button type="button" variant="danger-soft" onClick={() => cancel(false)} loading={busy === "one"} disabled={busy !== null}>Yalnız bu ay</Button>
            <Button type="button" variant="danger" onClick={() => cancel(true)} loading={busy === "all"} disabled={busy !== null}>Kalan bütün taksitler</Button>
          </>
        ) : (
          <Button type="button" variant="danger" onClick={() => cancel(false)} loading={busy === "one"}>Kalemi iptal et</Button>
        )}
      </ModalFooter>
    </Modal>
  );
}
