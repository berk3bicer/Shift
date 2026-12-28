"use client";

import { useState, type ReactNode } from "react";
import Fold from "./Fold";
import { Badge, Button, Checkbox, Input, Select } from "@/components/ui";
import {
  columnRows, DAY_CODES, dayOf, FIELD_GROUPS, missingDayCodes, pickedColumns, type ColumnPick, type DayCodes, type PayrollColumn,
} from "@/lib/payroll-file";

export type FileSettings = {
  picks: Record<number, ColumnPick>;
  dayCodes: Partial<DayCodes>;
  writeZeros: boolean;
  decimalSeparator: string;
};

// Sütun sütun "buraya ne yazılsın". Ardışık gün sütunları tek satırda durur.
export default function ColumnsForm({
  columns,
  settings,
  csv,
  layout,
  onChange,
}: {
  csv: boolean; // küsurat yalnız metin dosyasında anlamlı
  layout: ReactNode; // sayfa ve satır seçimi
  columns: PayrollColumn[];
  settings: FileSettings;
  onChange: (next: FileSettings) => void;
}) {
  const [showDays, setShowDays] = useState(false);
  const [showRest, setShowRest] = useState(false);
  const { picks, dayCodes } = settings;
  const pick = (index: number, field: string) => onChange({ ...settings, picks: { ...picks, [index]: { field, check: false } } });
  const hasDays = Object.values(pickedColumns(picks)).some((f) => dayOf(f));
  // Dolacak ve kontrol isteyen sütunlar açık. Önerisi olan, sonradan "Dokunma" yapılsa da yerinde kalır.
  const wanted = columns.filter((c) => c.suggestion || picks[c.index]?.field);
  const hidden = wanted.length ? columns.length - wanted.length : 0;
  const listed = showRest || !hidden ? columns : wanted;

  const row = (c: PayrollColumn) => (
    <li key={c.index} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center sm:gap-4">
      <label htmlFor={`col-${c.index}`} className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
          <span className="w-6 shrink-0 font-semibold tabular-nums">{c.letter}</span>
          <span className="min-w-0 break-words">{c.header || "Başlıksız sütun"}</span>
          {picks[c.index]?.check && <Badge tone="warning">Kontrol et</Badge>}
        </span>
        <span className="block break-words pl-8 text-[13px] text-muted">{c.sample ? `Örnek: ${c.sample}` : "Boş"}</span>
        {picks[c.index]?.field === "annualDays" && <span className="block pl-8 text-[13px] text-muted">Hafta tatili ve resmî tatil düşülerek yazılır.</span>}
      </label>
      <Select id={`col-${c.index}`} value={picks[c.index]?.field ?? ""} onChange={(e) => pick(c.index, e.target.value)}>
        <option value="">Dokunma</option>
        {FIELD_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.fields.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </optgroup>
        ))}
      </Select>
    </li>
  );

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {columnRows(listed, picks).flatMap((group) => {
          if (group.length === 1 || showDays) return group.map(row);
          const first = group[0];
          const last = group[group.length - 1];
          return [
            <li key={first.index} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p className="text-sm text-ink">
                <span className="font-semibold">{first.letter}–{last.letter}</span> Ayın {dayOf(picks[first.index].field)}–{dayOf(picks[last.index].field)}. günleri
              </p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowDays(true)}>Tek tek göster</Button>
            </li>,
          ];
        })}
      </ul>

      {hidden > 0 && !showRest && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
          <p className="text-[13px] text-muted">{hidden} sütuna dokunulmayacak</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowRest(true)}>Göster</Button>
        </div>
      )}

      <Fold title="Ayrıntılar" force={missingDayCodes(picks, dayCodes)}>
        <div className="space-y-4">
          {layout}
      {hasDays && (
        <fieldset>
          <legend className="text-sm font-medium text-ink">Gün kutularına hangi harf yazılsın?</legend>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
            {DAY_CODES.map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-2 text-[13px] text-ink-soft">
                <span className="min-w-0">{label}</span>
                <Input
                  className="w-14! shrink-0 text-center"
                  maxLength={3}
                  value={dayCodes[key] ?? ""}
                  onChange={(e) => onChange({ ...settings, dayCodes: { ...dayCodes, [key]: e.target.value } })}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-ink">
        <Checkbox checked={settings.writeZeros} onChange={(e) => onChange({ ...settings, writeZeros: e.target.checked })} />
        Sıfır olan yerlere 0 yaz
      </label>
      {csv && <label className="flex flex-wrap items-center gap-3 text-sm text-ink">
        Küsurat
        <Select wrapperClassName="w-44" value={settings.decimalSeparator} onChange={(e) => onChange({ ...settings, decimalSeparator: e.target.value })}>
          <option value=",">Virgülle (8,5)</option>
          <option value=".">Noktayla (8.5)</option>
        </Select>
      </label>}
        </div>
      </Fold>
    </div>
  );
}
