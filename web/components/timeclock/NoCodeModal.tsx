"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, endBreak, requestClock, startBreak } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { ClockAction, ClockState } from "@/lib/clock-state";
import { isUnreachable } from "@/lib/offline-clock";
import { useWallClock } from "@/lib/use-wall-clock";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter } from "@/components/ui";
import RollingClock from "./RollingClock";
import { BreakTypeButtons } from "./BreakTypes";
import type { ClockRuleDto } from "@/lib/types";

const REASONS = ["Ekran kapalı", "Kod okunmuyor", "Kameram açılmıyor"];

const CHOICE = "min-h-10 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-ink transition-[background-color,border-color,color,scale] duration-150 ease-out hover:border-line-hover active:scale-[0.97] motion-reduce:active:scale-100 desk:min-h-9 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white";

const TITLE: Record<Exclude<ClockAction, "cancel">, string> = {
  in: "Kod okutmadan giriş yap",
  out: "Kod okutmadan çıkış yap",
  breakStart: "Kod okutmadan molaya çık",
  breakEnd: "Kod okutmadan moladan dön",
};

const SUBMIT: Record<Exclude<ClockAction, "cancel">, string> = { in: "Giriş yap", out: "Çıkış yap", breakStart: "Molaya çık", breakEnd: "Moladan dön" };

// "Kodu okutamıyorum": ekran kapalı, kamera bozuk, müdür henüz gelmemiş. Saat sunucuda o an yazılır,
// kişi değiştiremez; yönetici onaylar, düzeltir ya da reddeder. İçerideki kişi önce ne yapacağını seçer.
export default function NoCodeModal({
  branchId,
  state,
  rule,
  onClose,
  onUnreachable,
}: {
  branchId: string;
  state: ClockState;
  rule: ClockRuleDto; // needsApproval: sahibin kaydı beklemez
  onClose: () => void;
  onUnreachable?: (at: number) => void; // sunucuya ulaşılamadı: basıldığı anla telefona yazılabilir
}) {
  const router = useRouter();
  const now = useWallClock();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const choices: { value: Exclude<ClockAction, "cancel">; label: string }[] =
    state === "break" ? [{ value: "breakEnd", label: "Moladan dönüş" }, { value: "out", label: "Çıkış" }]
    : state === "in" && rule.trackBreaks ? [{ value: "breakStart", label: "Mola" }, { value: "out", label: "Çıkış" }]
    : [];
  const [picked, setPicked] = useState<Exclude<ClockAction, "cancel"> | null>(null);
  const action = choices.length === 0 ? (state === "out" ? "in" : "out") : picked;
  const types = rule.breakTypes;
  const [type, setType] = useState<string | null>(null);
  const typeId = type ?? (types.length === 1 ? types[0].id : null);
  const needsApproval = action === "breakStart" ? rule.breakNeedsApproval : rule.needsApproval;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!action) return setError("Önce ne yapacağını seç.");
    if (action === "breakStart" && !typeId) return setError("Mola türünü seç.");
    if (lock.current) return;
    lock.current = true;
    setError(null);
    setSaving(true);
    const at = Date.now();
    try {
      const why = note.trim() || null;
      if (action === "breakStart") await startBreak(4, why, typeId!);
      else if (action === "breakEnd") await endBreak(4, why);
      else await requestClock(action === "in" ? branchId : null, why);
      router.refresh();
      onClose();
    } catch (err) {
      if (onUnreachable && isUnreachable(err)) return onUnreachable(at);
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
      setSaving(false);
      lock.current = false;
    }
  }

  const effect =
    action === "breakStart" ? (needsApproval ? "Molan yöneticin onaylayınca başlar." : "Molan hemen başlar.")
    : `${action === "in" ? "Girişin" : action === "breakEnd" ? "Dönüşün" : action === "out" ? "Çıkışın" : "İşlemin"} bu saatle kaydedilir${needsApproval ? " ve onaya gider" : ""}.`;

  return (
    <Modal title={action ? TITLE[action] : "Kod okutamıyorum"} onClose={onClose} dismissible={!saving} size="sm">
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          {choices.length > 0 && (
            <div role="group" aria-label="Ne yapacaksın?" className="grid grid-cols-2 gap-2">
              {choices.map((c) => (
                <button key={c.value} type="button" aria-pressed={picked === c.value} disabled={saving} onClick={() => { setPicked(c.value); setError(null); }} className={cn(CHOICE, "min-h-11")}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {action === "breakStart" && types.length > 1 && (
            <div role="group" aria-label="Mola türü" className="grid gap-2">
              <BreakTypeButtons types={types} pressed={type} disabled={saving} onPick={(id) => { setType(id); setError(null); }} />
            </div>
          )}
          <div className="flex flex-col items-center rounded-xl bg-espresso px-4 pb-4 pt-1 text-center text-foam">
            <RollingClock time={now?.slice(11) ?? "00:00"} className={cn("text-[3.25rem]", !now && "invisible")} />
            <p className="text-[13px] text-latte">{effect}</p>
          </div>
          <Field label="Neden okutamadın?" htmlFor="no-code-note" optional>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {REASONS.map((reason) => (
                <button key={reason} type="button" aria-pressed={note === reason} onClick={() => setNote(note === reason ? "" : reason)} className={CHOICE}>
                  {reason}
                </button>
              ))}
            </div>
            <Input id="no-code-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={90} placeholder="Başka bir neden yaz" autoComplete="off" />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving} disabled={!action}>
            {action ? SUBMIT[action] : "Kaydet"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
