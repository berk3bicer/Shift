"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Modal, ModalFooter } from "./Modal";
import { Button } from "./Button";

// Tarayıcının yerel onay kutusu yerine tasarıma uygun onay penceresi (Promise döner).
//
//   const { confirm, confirmDialog } = useConfirm();
//   async function onDelete() {
//     const ok = await confirm({
//       title: "Görev silinsin mi?",
//       description: "Bu işlem geri alınamaz.",
//       confirmLabel: "Sil",
//       tone: "danger",
//     });
//     if (!ok) return;
//     …
//   }
//   return (<>…{confirmDialog}</>);
export type ConfirmOptions = {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger → kırmızı onay butonu (silme, pasifleştirme, reddetme). */
  tone?: "default" | "danger";
};

export function useConfirm() {
  const [pending, setPending] = useState<
    (ConfirmOptions & { resolve: (value: boolean) => void }) | null
  >(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending((prev) => {
          prev?.resolve(false);
          return { ...options, resolve };
        });
      }),
    [],
  );

  const settle = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };

  const confirmDialog = pending ? (
    <Modal size="sm" title={pending.title} description={pending.description} onClose={() => settle(false)}>
      <div className="h-4" />
      <ModalFooter>
        <Button
          type="button"
          variant="secondary"
          onClick={() => settle(false)}
          data-autofocus={pending.tone === "danger" ? true : undefined}
        >
          {pending.cancelLabel ?? "Vazgeç"}
        </Button>
        <Button
          type="button"
          variant={pending.tone === "danger" ? "danger" : "primary"}
          onClick={() => settle(true)}
          data-autofocus={pending.tone === "danger" ? undefined : true}
        >
          {pending.confirmLabel ?? "Onayla"}
        </Button>
      </ModalFooter>
    </Modal>
  ) : null;

  return { confirm, confirmDialog };
}
