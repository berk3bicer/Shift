"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { ShiftStatus, type PositionDto } from "@/lib/types";
import { createPosition, deletePosition, updatePosition, ApiClientError } from "@/lib/api-client";
import { POSITION_COLORS, positionTone } from "@/lib/position-color";
import ShiftCard from "@/components/schedule/ShiftCard";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, useConfirm } from "@/components/ui";

// Pozisyonun adı, rengi ve SAAT ÜCRETİ. Ücret çizelgedeki işçilik maliyetini ve bordroyu besler.
// Silme kuralı sunucuda: hiç kullanılmadıysa silinir, yalnız geçmişte kullanıldıysa listelerden
// kalkar, aktif kişisi ya da gelecek vardiyası varsa hata döner.
export default function PositionModal({
  position,
  others,
  canSetRate,
  seesPay,
  onClose,
  onSaved,
}: {
  position: PositionDto | null;
  others: PositionDto[]; // aynı rengi iki pozisyona vermemek için
  canSetRate: boolean;
  seesPay: boolean; // ücreti kapalı yöneticiye ücret alanı çıkmaz; boş giden ücret sunucuda değişmez
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(position?.name ?? "");
  const [rate, setRate] = useState(position?.hourlyRate != null ? String(position.hourlyRate) : "");
  const usedBy = (hex: string) => others.filter((p) => positionTone(p.colorCode) === hex).map((p) => p.name);
  const [color, setColor] = useState<string>(() =>
    position?.colorCode ? positionTone(position.colorCode) : (POSITION_COLORS.find((c) => usedBy(c.hex).length === 0) ?? POSITION_COLORS[0]).hex,
  );
  const chosen = POSITION_COLORS.find((c) => c.hex === color);
  const clash = usedBy(color);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) { setError("Pozisyon adı zorunlu."); return; }
    // Yönetici ücreti değiştiremez: mevcut değer aynen gönderilir (yeni pozisyonda boş).
    const parsed = !canSetRate ? (position?.hourlyRate ?? null) : rate.trim() === "" ? null : Number(rate.replace(",", "."));
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) { setError("Saat ücreti geçerli bir sayı olmalı."); return; }
    setSaving(true);
    try {
      if (position) {
        await updatePosition(position.id, { name: trimmed, colorCode: color, hourlyRate: parsed, isActive: position.isActive });
      } else {
        await createPosition({ name: trimmed, colorCode: color, hourlyRate: parsed });
      }
      onSaved(position ? `${trimmed} güncellendi.` : `${trimmed} eklendi.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  async function act(action: () => Promise<string>) {
    setError(null);
    setSaving(true);
    try {
      onSaved(await action());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "İşlem başarısız.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const reopen = (p: PositionDto) =>
    act(async () => {
      await updatePosition(p.id, { name: p.name, colorCode: p.colorCode, hourlyRate: p.hourlyRate, isActive: true });
      return `${p.name} geri açıldı.`;
    });

  async function remove(p: PositionDto) {
    const ok = await confirm({
      title: `${p.name} silinsin mi?`,
      description: "Hiç kullanılmadıysa silinir, geçmişte kullanıldıysa yalnız listelerden kalkar.",
      confirmLabel: "Pozisyonu sil",
      tone: "danger",
    });
    if (!ok) return;
    await act(async () => {
      const { deleted } = await deletePosition(p.id);
      return deleted ? `${p.name} silindi.` : `${p.name} geçmişte kullanıldığı için listelerden kaldırıldı.`;
    });
  }

  return (
    <>
    {confirmDialog}
    <Modal title={position ? "Pozisyonu düzenle" : "Yeni pozisyon"} onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Ad" htmlFor="pos-name">
            <Input id="pos-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Örn: Kasiyer" data-autofocus />
          </Field>
          {seesPay && (
            <Field label="Saat ücreti (₺)" htmlFor="pos-rate" optional hint={canSetRate ? "Brüt saatlik ücret. Boş bırakılırsa maliyet ve bordro hesabına katılmaz." : "Saat ücretini yalnızca işletme sahibi değiştirir."}>
              <Input id="pos-rate" disabled={!canSetRate} type="number" inputMode="decimal" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Örn: 180" />
            </Field>
          )}
          <fieldset>
            <legend className="text-sm font-medium text-ink">Renk</legend>
            <div className="mt-2.5 grid grid-cols-[repeat(5,auto)] justify-between gap-y-2.5 desk:grid-cols-[repeat(10,auto)]">
              {POSITION_COLORS.map((c) => {
                const owners = usedBy(c.hex);
                return (
                  <label key={c.hex} title={owners.length ? `${c.name} (${owners.join(", ")})` : c.name} className="relative flex size-11 cursor-pointer items-center justify-center desk:size-9">
                    <input
                      type="radio"
                      name="pos-color"
                      value={c.hex}
                      checked={color === c.hex}
                      onChange={() => setColor(c.hex)}
                      aria-label={owners.length ? `${c.name}, kullanan: ${owners.join(", ")}` : c.name}
                      className="peer absolute inset-0 cursor-pointer opacity-0"
                    />
                    <span
                      aria-hidden="true"
                      className="flex size-9 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 desk:size-7"
                      style={{ backgroundColor: c.hex }}
                    >
                      {color === c.hex ? <Check className="size-4" strokeWidth={2.5} /> : owners.length > 0 && <span className="size-1.5 rounded-full bg-white" />}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="min-w-0 text-xs text-muted" aria-live="polite">
                <span className="block text-sm text-ink">{chosen?.name ?? "Eski renk"}</span>
                {clash.length > 0
                  ? <span className="text-warning-ink">Kullanan: {clash.join(", ")}. Çizelgede karışır.</span>
                  : chosen && `Pantone ${chosen.code} TCX`}
              </p>
              <div aria-hidden="true" className="w-36 shrink-0">
                <ShiftCard title={name.trim() || "Pozisyon"} shift={{ userFullName: "Ad Soyad", positionColor: color, startTime: "2026-01-01T08:00:00Z", endTime: "2026-01-01T16:00:00Z", status: ShiftStatus.Published }} />
              </div>
            </div>
          </fieldset>
        </ModalBody>
        <ModalFooter>
          {position && (
            <div className="flex gap-1 max-sm:justify-center sm:-ml-2 sm:mr-auto">
              <Button type="button" variant="ghost" disabled={saving} onClick={() => void remove(position)}>
                Pozisyonu sil
              </Button>
              {!position.isActive && (
                <Button type="button" variant="ghost" disabled={saving} onClick={() => void reopen(position)}>
                  Geri aç
                </Button>
              )}
            </div>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
    </>
  );
}
