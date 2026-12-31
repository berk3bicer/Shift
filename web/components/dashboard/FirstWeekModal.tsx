"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import type { PositionDto } from "@/lib/types";
import { planWeek, ApiClientError } from "@/lib/api-client";
import { DAY_CHIPS, EVERY_DAY } from "@/lib/checklist";
import { cn } from "@/lib/cn";
import { addDaysIso, formatDayRange, todayIso } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { planItems, planShifts, planTotal } from "@/lib/week-plan";
import { Alert, Button, Field, IconButton, Input, Modal, ModalBody, ModalFooter, SegmentedControl } from "@/components/ui";

const MAX = 9;

// İlk hafta: açılış-kapanış saati ve kaç kişi gerektiğinden taslak çizelge. Kişiler çizelgede yerleştirilir.
export default function FirstWeekModal({
  branchId,
  monday,
  positions,
  opens: defaultOpens,
  closes: defaultCloses,
  onClose,
}: {
  branchId: string;
  monday: string; // içinde bulunulan haftanın Pazartesi'si
  positions: PositionDto[];
  opens: string; // işletmenin alanının saatleri
  closes: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [week, setWeek] = useState<"next" | "this">("next");
  const [opens, setOpens] = useState(defaultOpens);
  const [closes, setCloses] = useState(defaultCloses);
  const [days, setDays] = useState(EVERY_DAY);
  // İlk üç pozisyondan birer kişiyle başlar; sayılar vardiya sırasına göre tutulur.
  const [needs, setNeeds] = useState<Record<string, number[]>>(() =>
    Object.fromEntries(positions.map((p, i) => [p.id, i < 3 ? [1, 1, 1] : [0, 0, 0]])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shifts = planShifts(opens, closes);
  const items = planItems(days, shifts, needs);
  const weekStart = week === "next" ? addDaysIso(monday, 7) : monday;
  // Sunucu da böyle sayar: içinde bulunulan haftada geçmiş günler atlanır.
  const total = planTotal(items.filter((i) => addDaysIso(weekStart, i.day) >= todayIso()));

  const change = (id: string, shift: number, by: number) =>
    setNeeds((cur) => ({ ...cur, [id]: cur[id].map((n, i) => (i === shift ? Math.min(MAX, Math.max(0, n + by)) : n)) }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (shifts.length === 0) { setError("Açılış ve kapanış saatini yaz. Arada en az 1 saat olmalı."); return; }
    if (total === 0) { setError("En az bir gün ve bir kişi seç."); return; }
    setError(null);
    setSaving(true);
    try {
      await planWeek(branchId, weekStart, "Standart hafta", items);
      router.push(`/schedule?week=${weekStart}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Hafta kurulamadı. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title="İlk haftanı kur"
      description="Kaç kişi gerektiğini yaz, boş vardiyalar taslak olarak açılsın. Kişileri çizelgede yerleştirirsin."
      size="lg"
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
        <ModalBody className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}

          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink-soft">Hangi hafta?</p>
            <SegmentedControl
              label="Hafta"
              value={week}
              onChange={setWeek}
              options={[
                { value: "next", label: "Gelecek hafta" },
                { value: "this", label: "Bu hafta" },
              ]}
            />
            <p className="text-xs text-muted">
              {formatDayRange(weekStart, addDaysIso(weekStart, 6))}
              {week === "this" && ". Geçmiş günlere vardiya açılmaz."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Açılış" htmlFor="fw-open">
              <Input id="fw-open" type="time" step={1800} value={opens} onChange={(e) => setOpens(e.target.value)} />
            </Field>
            <Field label="Kapanış" htmlFor="fw-close">
              <Input id="fw-close" type="time" step={1800} value={closes} onChange={(e) => setCloses(e.target.value)} />
            </Field>
          </div>

          <div className="space-y-1.5" role="group" aria-label="Açık olduğun günler">
            <p className="text-[13px] font-medium text-ink-soft">Açık olduğun günler</p>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_CHIPS.map((d, i) => {
                const on = (days & (1 << i)) !== 0;
                return (
                  <button
                    key={d.short}
                    type="button"
                    aria-pressed={on}
                    aria-label={d.long}
                    onClick={() => setDays((cur) => cur ^ (1 << i))}
                    className={cn(
                      "h-10 rounded-lg border text-[13px] font-medium transition-colors",
                      on ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-ink-soft hover:bg-subtle",
                    )}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {shifts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium text-ink-soft">Bir günde kaç kişi gerekiyor?</p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {positions.map((p) => (
                  <li key={p.id} className="px-3.5 py-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(p.colorCode) }} />
                      {p.name}
                    </p>
                    <div className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
                      {shifts.map((s, i) => (
                        <div key={s.label} className="flex items-center justify-between gap-2">
                          <span className="text-[13px] leading-5 text-ink-soft">
                            {s.label}
                            <span className="block whitespace-nowrap text-xs tabular-nums text-muted">{s.start}–{s.end}</span>
                          </span>
                          <span className="flex shrink-0 items-center">
                            <IconButton type="button" label={`${p.name}, ${s.label}: azalt`} disabled={needs[p.id][i] === 0} onClick={() => change(p.id, i, -1)}>
                              <Minus />
                            </IconButton>
                            <span aria-live="polite" className="w-6 text-center text-sm font-medium tabular-nums text-ink">{needs[p.id][i]}</span>
                            <IconButton type="button" label={`${p.name}, ${s.label}: artır`} disabled={needs[p.id][i] === MAX} onClick={() => change(p.id, i, 1)}>
                              <Plus />
                            </IconButton>
                          </span>
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <p className="text-xs text-muted sm:mr-auto">{week === "this" ? "Bu hafta" : "Haftada"} {total} vardiya. Düzen, şablon olarak da saklanır.</p>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Haftayı kur</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
