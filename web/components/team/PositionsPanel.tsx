"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Plus, Pencil } from "lucide-react";
import type { PositionDto, StaffDto } from "@/lib/types";
import { createPosition, updatePosition, ApiClientError } from "@/lib/api-client";
import { POSITION_SWATCHES, positionTone } from "@/lib/position-color";
import { formatMoney } from "@/lib/format";
import {
  Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, ModalBody, ModalFooter,
} from "@/components/ui";

// Pozisyonlar: ad, renk ve SAAT ÜCRETİ burada tutulur. Saat ücreti çizelgedeki işçilik maliyetini
// ve bordroyu besler. Silme yok: vardiya ve bordro geçmişi pozisyona bağlı, bu yüzden
// "kullanımdan kaldır" var (aktif personeli olan pozisyon kaldırılamaz).
export default function PositionsPanel({ positions, staff, canSetRate }: { positions: PositionDto[]; staff: StaffDto[]; canSetRate: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<PositionDto | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const countOf = (id: string) => staff.filter((s) => s.positionId === id && s.isActive).length;

  async function toggleActive(p: PositionDto) {
    setError(null);
    try {
      await updatePosition(p.id, { name: p.name, colorCode: p.colorCode, hourlyRate: p.hourlyRate, isActive: !p.isActive });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "İşlem başarısız.");
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={<BriefcaseBusiness />}
        title="Pozisyonlar ve saat ücretleri"
        description="Çizelgedeki işçilik maliyeti ve bordro bu ücretlerden hesaplanır."
        divider
        actions={
          <Button type="button" variant="secondary" size="sm" leftIcon={<Plus />} onClick={() => setEditing("new")}>
            Yeni pozisyon
          </Button>
        }
      />
      {error && (
        <div className="px-5 pt-4">
          <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>
        </div>
      )}
      {positions.length === 0 ? (
        <EmptyState compact icon={<BriefcaseBusiness />} title="Henüz pozisyon yok" description="Barista, kasiyer gibi pozisyonlar ekleyip saat ücretini gir." />
      ) : (
        <ul className="divide-y divide-line">
          {positions.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ backgroundColor: positionTone(p.colorCode) }} />
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${p.isActive ? "text-ink" : "text-muted"}`}>{p.name}</p>
                <p className="text-xs text-muted">{countOf(p.id)} aktif personel</p>
              </div>
              <p className="text-sm tabular-nums text-ink-soft">
                {p.hourlyRate == null ? <span className="text-warning-ink">Ücret girilmedi</span> : `${formatMoney(p.hourlyRate)} / saat`}
              </p>
              {!p.isActive && <Badge tone="neutral">Kaldırıldı</Badge>}
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" leftIcon={<Pencil />} onClick={() => setEditing(p)}>
                  <span className="sr-only sm:not-sr-only">Düzenle</span>
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => toggleActive(p)}>
                  {p.isActive ? "Kaldır" : "Geri aç"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <PositionModal
          position={editing === "new" ? null : editing}
          canSetRate={canSetRate}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </Card>
  );
}

function PositionModal({
  position,
  canSetRate,
  onClose,
  onSaved,
}: {
  position: PositionDto | null;
  canSetRate: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(position?.name ?? "");
  const [rate, setRate] = useState(position?.hourlyRate != null ? String(position.hourlyRate) : "");
  const [color, setColor] = useState<string>(position?.colorCode ? positionTone(position.colorCode) : POSITION_SWATCHES[4]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={position ? "Pozisyonu düzenle" : "Yeni pozisyon"} onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Ad" htmlFor="pos-name">
            <Input id="pos-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Örn: Barista" autoFocus />
          </Field>
          <Field label="Saat ücreti (₺)" htmlFor="pos-rate" optional hint={canSetRate ? "Brüt saatlik ücret. Boş bırakılırsa maliyet ve bordro hesabına katılmaz." : "Saat ücretini yalnızca işletme sahibi değiştirir."}>
            <Input id="pos-rate" disabled={!canSetRate} type="number" inputMode="decimal" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Örn: 180" />
          </Field>
          <Field label="Renk" htmlFor="pos-color-0">
            <div role="radiogroup" aria-label="Pozisyon rengi" className="flex flex-wrap gap-2">
              {POSITION_SWATCHES.map((hex, i) => (
                <button
                  key={hex}
                  id={`pos-color-${i}`}
                  type="button"
                  role="radio"
                  aria-checked={color === hex}
                  aria-label={`Renk ${i + 1} / ${POSITION_SWATCHES.length}`}
                  onClick={() => setColor(hex)}
                  className={`size-10 rounded-full border-2 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 ${color === hex ? "scale-110 border-ink" : "border-transparent"}`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
