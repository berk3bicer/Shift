"use client";

import { useState } from "react";
import { Button, ButtonLink, Input, Select } from "@/components/ui";
import { todayIso } from "@/lib/date";
import { BASIS, BASIS_LABEL, type PayrollPerson, peopleProblems } from "@/lib/payroll-file";

// 1. adım: dosyayı durduran ne varsa burada, her biri yapılacak işiyle.
export default function PeopleStep({
  people,
  exclude,
  month,
  saving,
  onBasis,
  onExclude,
  onEndDate,
  onDone,
}: {
  people: PayrollPerson[];
  exclude: string[];
  month: string;
  saving: boolean;
  onBasis: (userIds: string[], basis: number) => void;
  onExclude: (userIds: string[], out: boolean) => void;
  onEndDate: (userId: string, endDate: string) => void;
  onDone: () => void;
}) {
  const { inFile, uncertain, basis, other, ready } = peopleProblems(people, exclude);
  // Daha önce seçilenler de buradan değiştirilebilir.
  const blank = inFile.filter((p) => !p.uncertain && p.blankDays > 0);
  const excluded = people.filter((p) => exclude.includes(p.userId));
  // Ayrılanın günü tahmin edilmez: öneri dolu gelir, kaydedilmeden geçmez.
  const leavers = inFile.filter((p) => !p.active);
  const [dates, setDates] = useState<Record<string, string>>({});

  return (
    <div className="divide-y divide-line">
      {uncertain.length > 0 && (
        <div className="px-5 py-4 max-sm:px-4">
          <p className="text-sm font-medium text-ink">{uncertain.length} kişinin saati kesin değil</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {uncertain.map((p) => p.name).join(", ")}. Çıkışı eksik ya da onay bekleyen kaydı düzelt.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href={`/timeclock?month=${month}`} variant="secondary" size="sm">Puantajı aç</ButtonLink>
            <Button type="button" variant="ghost" size="sm" onClick={() => onExclude(uncertain.map((p) => p.userId), true)}>
              Bu kişileri dosyadan çıkar
            </Button>
          </div>
        </div>
      )}

      {blank.length > 0 && (
        <div className="px-5 py-4 max-sm:px-4">
          <p className="text-sm font-medium text-ink">Kaydı olmayan günler ne sayılsın?</p>
          <p className="mt-0.5 text-[13px] text-muted">Maaşlıda kaydı olmayan gün de çalışılmış sayılır, gün kadar çalışanda sayılmaz. Seçimin hatırlanır.</p>
          {blank.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {[BASIS.fullMonth, BASIS.workedDays].map((value) => (
                <Button key={value} type="button" variant="secondary" size="sm" disabled={saving} onClick={() => onBasis(blank.map((p) => p.userId), value)}>
                  Hepsi {value === BASIS.fullMonth ? "maaşlı" : "gün kadar"}
                </Button>
              ))}
            </div>
          )}
          <ul className="mt-2 divide-y divide-line">
            {blank.map((p) => (
              <li key={p.userId} className="grid gap-1.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_19rem] sm:items-center sm:gap-4">
                <label htmlFor={`basis-${p.userId}`} className="text-sm text-ink">
                  {p.name} <span className="text-[13px] tabular-nums text-muted">{p.blankDays} gün kaydı yok</span>
                </label>
                <Select id={`basis-${p.userId}`} value={p.basis} disabled={saving} onChange={(e) => onBasis([p.userId], Number(e.target.value))}>
                  {p.basis === BASIS.unset && <option value={BASIS.unset}>Seç</option>}
                  <option value={BASIS.fullMonth}>{BASIS_LABEL[BASIS.fullMonth]}</option>
                  <option value={BASIS.workedDays}>{BASIS_LABEL[BASIS.workedDays]}</option>
                </Select>
              </li>
            ))}
          </ul>
        </div>
      )}

      {leavers.map((p) => {
        const value = dates[p.userId] ?? p.endDate ?? p.suggestedEndDate ?? "";
        return (
          <form
            key={p.userId}
            className="px-5 py-4 max-sm:px-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (value) onEndDate(p.userId, value);
            }}
          >
            <p className="text-sm font-medium text-ink">{p.name} ekipten ayrılmış</p>
            {p.issues.length > 0 && <p className="text-[13px] text-muted">{p.issues.join(" ")}</p>}
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="text-[13px] text-muted">
                Ayrıldığı gün
                <Input type="date" className="mt-1 w-44!" required max={todayIso()} value={value} onChange={(e) => setDates({ ...dates, [p.userId]: e.target.value })} />
              </label>
              <Button type="submit" variant="secondary" disabled={saving || !value || value === p.endDate}>Kaydet</Button>
              <Button type="button" variant="ghost" aria-label={`${p.name}: dosyadan çıkar`} onClick={() => onExclude([p.userId], true)}>Dosyadan çıkar</Button>
            </div>
            {!p.endDate && value !== "" && value === p.suggestedEndDate && <p className="mt-1 text-[13px] text-muted">Kayıtlara göre önerildi. Doğruysa kaydet.</p>}
          </form>
        );
      })}

      {other.filter((p) => p.active).map((p) => (
        <div key={p.userId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 max-sm:px-4">
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm font-medium text-ink">{p.name}</p>
            <p className="text-[13px] text-muted">{p.issues.join(" ")}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => onExclude([p.userId], true)}>Dosyadan çıkar</Button>
        </div>
      ))}

      {excluded.length > 0 && (
        <div className="px-5 py-4 max-sm:px-4">
          <p className="text-sm font-medium text-ink">Dosyaya girmeyecekler</p>
          <ul>
            {excluded.map((p) => (
              <li key={p.userId} className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted">{p.name}</span>
                <Button type="button" variant="ghost" size="sm" aria-label={`${p.name}: dosyaya geri al`} onClick={() => onExclude([p.userId], false)}>Geri al</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 px-5 py-3 max-sm:px-4">
        <Button type="button" disabled={!ready || inFile.length === 0} loading={saving} onClick={onDone}>Devam</Button>
        {!ready && <p className="text-[13px] text-muted">{basis.length > 0 ? "Önce boş günler için seçim yap." : "Önce yukarıdakileri çöz."}</p>}
      </div>
    </div>
  );
}
