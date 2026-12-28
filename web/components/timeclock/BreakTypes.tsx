"use client";

import { Coffee } from "lucide-react";
import { deductionHint } from "@/lib/clock-state";
import { cn } from "@/lib/cn";
import { Alert, Button, Modal, ModalBody } from "@/components/ui";
import type { BreakTypeDto } from "@/lib/types";
import type { useClockActions } from "./useClockActions";

/** Her tür büyük bir düğme: ad, süre ve ücrete etkisi. pressed: seçim önce işaretlenip sonra gönderiliyorsa. */
export function BreakTypeButtons({ types, loadingId, disabled, pressed, onPick }: {
  types: BreakTypeDto[];
  loadingId?: string | null;
  disabled: boolean;
  pressed?: string | null;
  onPick: (id: string) => void;
}) {
  return types.map((t) => (
    <Button
      key={t.id}
      type="button"
      variant="secondary"
      size="lg"
      fullWidth
      className={cn("h-auto! min-h-16 justify-start! whitespace-normal! py-2.5! text-left", pressed === t.id && "border-ink! bg-subtle!")}
      aria-pressed={pressed === undefined ? undefined : pressed === t.id}
      leftIcon={<Coffee />}
      loading={loadingId === t.id}
      disabled={disabled}
      onClick={() => onPick(t.id)}
    >
      <span className="min-w-0">
        <span className="block text-base font-semibold wrap-anywhere">{t.name}, {t.minutes} dk</span>
        <span className="block text-[13px] font-normal text-muted">{deductionHint(t.deduction)}</span>
      </span>
    </Button>
  ));
}

/** "Molaya çık"a basınca birden çok tür varsa. */
export function BreakTypeModal({ clock, needsApproval }: { clock: ReturnType<typeof useClockActions>; needsApproval: boolean }) {
  return (
    <Modal
      title="Hangi mola?"
      description={needsApproval ? "Molan, yöneticin onaylayınca başlar." : undefined}
      onClose={clock.closeTypes}
      dismissible={!clock.busy}
      size="sm"
    >
      <ModalBody>
        {clock.error && <Alert tone="danger">{clock.error}</Alert>}
        <div className="grid gap-2.5">
          <BreakTypeButtons types={clock.types} loadingId={clock.loading === "breakStart" ? clock.pickedType : null} disabled={clock.busy} onPick={clock.pickType} />
        </div>
      </ModalBody>
    </Modal>
  );
}
