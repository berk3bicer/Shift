"use client";

import { formatMoney } from "@/lib/format";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PositionDto, StaffDto } from "@/lib/types";
import { changeStaffPosition, setStaffRate, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Bir personelin pozisyonunu değiştirir. Yeni ücret SONRAKİ hesaplara yansır;
// kapanmış bordro kayıtları donmuş kalır.
export default function PositionChangeModal({
  member,
  positions,
  canSetRate,
  onClose,
  onSaved,
}: {
  canSetRate: boolean; // ücreti yalnız işletme sahibi değiştirir
  member: StaffDto;
  positions: PositionDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [positionId, setPositionId] = useState(member.positionId ?? "");
  const [rate, setRate] = useState(member.hourlyRateOverride != null ? String(member.hourlyRateOverride) : "");
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    let positionSaved = false;
    try {
      const trimmed = rate.trim();
      const newRate = trimmed === "" ? null : Number(trimmed.replace(",", "."));
      if (newRate != null && (!Number.isFinite(newRate) || newRate < 0)) {
        setError("Saat ücreti geçerli bir tutar olmalı.");
        return;
      }
      if (positionId !== (member.positionId ?? "")) {
        await changeStaffPosition(member.id, positionId || null);
        positionSaved = true;
      }
      if (canSetRate && newRate !== member.hourlyRateOverride) {
        await setStaffRate(member.id, newRate);
      }
      onSaved();
    } catch (err) {
      // Pozisyon kaydedildi ama ücret hata verdiyse liste eski kalmasın.
      if (positionSaved) router.refresh();
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  const selected = positions.find((p) => p.id === positionId);
  const rateHint = selected?.hourlyRate != null
    ? `Boşsa pozisyonun ücreti: ${formatMoney(selected.hourlyRate)} / saat`
    : "Boşsa pozisyonun ücreti geçerli; bu pozisyonda ücret tanımlı değil.";

  // Yönetici kişinin saat ücretini değiştiremez → ücreti farklı pozisyonlar kapalı (API de reddeder).
  // Kişiye özel ücreti olan kişide pozisyon ücreti kullanılmaz, seçim serbesttir.
  const currentRate = positions.find((p) => p.id === member.positionId)?.hourlyRate ?? null;
  const rateLocked = (positionRate: number | null) =>
    !canSetRate && member.hourlyRateOverride == null && positionRate !== currentRate;
  const anyLocked = !canSetRate && positions.some((p) => p.isActive && rateLocked(p.hourlyRate ?? null));

  const options = positions.filter((p) => p.isActive || p.id === member.positionId);

  return (
    <Modal
      title={canSetRate ? `${member.fullName}: pozisyon ve ücret` : `${member.fullName}: pozisyon`}
      description={canSetRate ? "Yeni saat ücreti sonraki hesaplamalara yansır; kapanmış bordro değişmez." : undefined}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field
            label="Pozisyon"
            htmlFor="chg-position"
            hint={anyLocked ? "Saat ücreti farklı pozisyona yalnızca işletme sahibi geçirebilir." : undefined}
          >
            <Select id="chg-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="" disabled={member.positionId != null && rateLocked(null)}>Pozisyon yok</option>
              {options.map((p) => (
                <option key={p.id} value={p.id} disabled={p.id !== member.positionId && rateLocked(p.hourlyRate ?? null)}>{p.name}{p.isActive ? "" : " (kaldırıldı)"}</option>
              ))}
            </Select>
          </Field>
          {canSetRate && (
          <Field label="Kişiye özel saat ücreti (₺)" htmlFor="chg-rate" optional hint={rateHint}>
            <Input
              id="chg-rate"
              type="number"
              min={0}
              step={0.01}
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </Field>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
