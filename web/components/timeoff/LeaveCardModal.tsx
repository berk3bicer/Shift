"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Printer } from "lucide-react";
import { addLeaveAdjustment, ApiClientError, fetchLeaveCard, removeLeaveAdjustment } from "@/lib/api-client";
import { formatDate, formatDayRange, formatDayShort } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { daysText } from "@/lib/month-end";
import { LeaveKind, type LeaveBalanceDto, type LeaveCardDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Skeleton, useConfirm } from "@/components/ui";
import PrintSheet from "@/components/print/PrintSheet";
import LeaveSetupModal from "./LeaveSetupModal";

type Line = LeaveCardDto["movements"][number];

function lineText(m: Line): string {
  if (m.kind === LeaveKind.Opening) return "Başlangıç bakiyesi";
  if (m.kind === LeaveKind.Entitlement) return `${m.year}. yıl hakkı`;
  if (m.kind === LeaveKind.Leave) return `İzin, ${formatDayRange(m.startDate ?? m.date, m.endDate ?? m.date)}`;
  return ["Düzeltme", m.note].filter(Boolean).join(": ");
}

const signedDays = (n: number) => (n > 0 ? `+${formatNumber(n)}` : `−${formatNumber(Math.abs(n))}`);

// Bir kişinin izin kartı: hareketler yürüyen bakiyeyle, düzeltme ve yazdırma.
export default function LeaveCardModal({
  person,
  onClose,
  onChanged,
}: {
  person: LeaveBalanceDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { confirm, confirmDialog } = useConfirm();
  const [card, setCard] = useState<LeaveCardDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      fetchLeaveCard(person.userId)
        .then((c) => setCard(c))
        .catch((e) => setError(e instanceof ApiClientError ? e.message : "İzin kartı alınamadı.")),
    [person.userId],
  );
  useEffect(() => { void load(); }, [load]);

  async function changed() {
    setError(null);
    await load();
    onChanged();
  }

  async function adjust(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const value = Number(days.replace("−", "-").replace(",", "."));
    if (!days.trim() || !Number.isFinite(value) || value === 0) return setError("Gün sayısını sıfırdan farklı yaz.");
    if (!note.trim()) return setError("Düzeltmenin nedenini yaz.");
    setSaving(true);
    setError(null);
    try {
      await addLeaveAdjustment(person.userId, value, note.trim());
      setAdjusting(false);
      setDays("");
      setNote("");
      await changed();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Düzeltme eklenemedi.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(entryId: string) {
    const ok = await confirm({ title: "Düzeltme silinsin mi?", description: "Kalan gün yeniden hesaplanır.", confirmLabel: "Sil", tone: "danger" });
    if (!ok) return;
    setError(null);
    try {
      await removeLeaveAdjustment(entryId);
      await changed();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Düzeltme silinemedi.");
    }
  }

  return (
    <>
      <Modal
        size="lg"
        title={person.fullName}
        description={person.employmentStartDate ? `İşe giriş ${formatDate(person.employmentStartDate)}` : "İşe giriş tarihi girilmedi"}
        onClose={onClose}
        dismissible={!saving}
      >
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {!card && !error && <div className="space-y-2" aria-busy="true"><Skeleton className="h-8 w-32" /><Skeleton className="h-24 w-full" /></div>}
          {card && (
            <>
              <p className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight tabular-nums text-ink">{card.remaining === null ? "—" : daysText(card.remaining)}</span>
                <span className="text-muted">kaldı</span>
              </p>
              {card.movements.length === 0 ? (
                <p className="text-muted">Henüz hareket yok. İlk yıllık hak bir yıl dolunca eklenir.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {card.movements.map((m, i) => (
                    <li key={m.entryId ?? m.timeOffRequestId ?? i} className="flex items-start gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-ink wrap-anywhere">{lineText(m)}</p>
                        <p className="text-xs text-muted">{formatDate(m.date)}{m.addedBy && m.kind === LeaveKind.Adjustment ? `, ${m.addedBy}` : ""}</p>
                        {person.canEdit && m.kind === LeaveKind.Adjustment && m.entryId && (
                          <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={() => remove(m.entryId!)}>
                            Sil<span className="sr-only">: {lineText(m)}</span>
                          </Button>
                        )}
                      </div>
                      <p className="w-14 shrink-0 text-right tabular-nums text-ink-soft">{signedDays(m.days)}</p>
                      <p className="w-14 shrink-0 text-right font-medium tabular-nums text-ink"><span className="sr-only">Kalan </span>{formatNumber(m.balance).replace("-", "−")}</p>
                    </li>
                  ))}
                </ul>
              )}
              {adjusting && (
                <form onSubmit={adjust} noValidate className="space-y-3 border-t border-line pt-4">
                  <Field label="Gün" htmlFor="adjust-days" hint="Eksiltmek için başına eksi koy.">
                    <Input id="adjust-days" autoComplete="off" autoFocus className="w-28! tabular-nums" value={days} onChange={(e) => setDays(e.target.value)} />
                  </Field>
                  <Field label="Nedeni" htmlFor="adjust-note">
                    <Input id="adjust-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setAdjusting(false)} disabled={saving}>Vazgeç</Button>
                    <Button type="submit" loading={saving}>Düzeltmeyi kaydet</Button>
                  </div>
                </form>
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter className="sm:flex-wrap">
          <Button type="button" variant="secondary" leftIcon={<Printer />} disabled={!card} onClick={() => window.print()}>Yazdır</Button>
          {person.canEdit && (
            <>
              <Button type="button" variant="secondary" leftIcon={<Pencil />} onClick={() => setEditing(true)}>Bilgileri düzenle</Button>
              <Button type="button" leftIcon={<Plus />} disabled={!card || !person.employmentStartDate || adjusting} onClick={() => setAdjusting(true)}>Düzeltme ekle</Button>
            </>
          )}
        </ModalFooter>
      </Modal>
      {editing && <LeaveSetupModal person={person} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void changed(); }} />}
      {confirmDialog}
      {card && (
        <PrintSheet>
          <p className="text-title">İzin kayıt belgesi</p>
          <p className="mt-1 text-sm">{card.businessName}</p>
          <p className="text-sm">{card.fullName}{card.positionName ? `, ${card.positionName}` : ""}</p>
          <p className="mb-4 text-sm">
            {card.employmentStartDate ? `İşe giriş: ${formatDate(card.employmentStartDate)}. ` : ""}
            {card.remaining === null ? "" : `Kalan yıllık izin: ${daysText(card.remaining)}.`}
          </p>
          <table className="w-full border-collapse text-xs [&_td]:border [&_td]:border-ink/40 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-ink/40 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left">
            <thead>
              <tr><th>Tarih</th><th>Açıklama</th><th>Gün</th><th>Kalan</th><th className="w-32">İmza</th></tr>
            </thead>
            <tbody>
              {card.movements.map((m, i) => (
                <tr key={i} className="break-inside-avoid tabular-nums">
                  <td>{formatDayShort(m.date)} {m.date.slice(0, 4)}</td>
                  <td>{lineText(m)}</td>
                  <td className="text-right">{signedDays(m.days)}</td>
                  <td className="text-right">{formatNumber(m.balance).replace("-", "−")}</td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </PrintSheet>
      )}
    </>
  );
}
