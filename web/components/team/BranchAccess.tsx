"use client";

import type { BranchDto } from "@/lib/types";
import { Checkbox } from "@/components/ui";

export type BranchAccessValue = { all: boolean; ids: string[] };

// Kişinin hangi şubeleri görüp yöneteceği. İşaretsiz şube kişinin panelinde hiç görünmez.
export default function BranchAccess({ branches, value, canGrantAll, onChange }: {
  branches: BranchDto[];
  value: BranchAccessValue;
  canGrantAll: boolean; // "Bütün şubeler" yetkisini yalnız sahip verir
  onChange: (value: BranchAccessValue) => void;
}) {
  const row = "flex min-h-10 items-center gap-2.5 text-sm text-ink";
  return (
    <fieldset>
      <legend className="text-[13px] font-medium text-ink-soft">Hangi şubelerde çalışıyor?</legend>
      <p className="mt-0.5 text-[13px] text-muted">İşaretlemediğin şubeyi göremez.</p>
      <div className="mt-1.5">
        {canGrantAll && (
          <label className={`${row} cursor-pointer border-b border-line pb-1`}>
            <Checkbox checked={value.all} onChange={(e) => onChange({ ...value, all: e.target.checked })} />
            <span>
              Bütün şubeler <span className="text-muted">(sonradan açılanlar da)</span>
            </span>
          </label>
        )}
        {branches.map((b) => (
          <label key={b.id} className={`${row} ${value.all ? "text-muted!" : "cursor-pointer"}`}>
            <Checkbox
              checked={value.all || value.ids.includes(b.id)}
              disabled={value.all}
              onChange={(e) => onChange({ ...value, ids: e.target.checked ? [...value.ids, b.id] : value.ids.filter((id) => id !== b.id) })}
            />
            {b.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
