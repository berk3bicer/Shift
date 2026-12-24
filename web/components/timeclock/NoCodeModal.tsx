"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, requestClock } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { useWallClock } from "@/lib/use-wall-clock";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter } from "@/components/ui";
import RollingClock from "./RollingClock";

const REASONS = ["Ekran kapalı", "Kod okunmuyor", "Kameram açılmıyor"];

// "Kodu okutamıyorum": ekran kapalı, kamera bozuk, müdür henüz gelmemiş. Saat sunucuda o an yazılır,
// kişi değiştiremez; yönetici onaylar, düzeltir ya da reddeder.
export default function NoCodeModal({
  branchId,
  leaving,
  needsApproval = true,
  onClose,
}: {
  branchId: string;
  leaving: boolean;
  needsApproval?: boolean; // sahibin kaydı beklemez
  onClose: () => void;
}) {
  const router = useRouter();
  const now = useWallClock();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await requestClock(leaving ? null : branchId, note.trim() || null);
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={leaving ? "Kod okutmadan çıkış yap" : "Kod okutmadan giriş yap"}
      onClose={onClose}
      dismissible={!saving}
      size="sm"
    >
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <div className="flex flex-col items-center rounded-xl bg-espresso px-4 pb-4 pt-1 text-center text-foam">
            <RollingClock time={now?.slice(11) ?? "00:00"} className={cn("text-[3.25rem]", !now && "invisible")} />
            <p className="text-[13px] text-latte">
              {leaving ? "Çıkışın" : "Girişin"} bu saatle kaydedilir{needsApproval && " ve onaya gider"}.
            </p>
          </div>
          <Field label="Neden okutamadın?" htmlFor="no-code-note" optional>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  aria-pressed={note === reason}
                  onClick={() => setNote(note === reason ? "" : reason)}
                  className="min-h-10 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-ink transition-[background-color,border-color,color,scale] duration-150 ease-out hover:border-line-hover active:scale-[0.97] motion-reduce:active:scale-100 desk:min-h-9 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
                >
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
          <Button type="submit" loading={saving}>
            {leaving ? "Çıkış yap" : "Giriş yap"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
