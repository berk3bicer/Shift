"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ApiClientError, createChecklist, updateChecklist } from "@/lib/api-client";
import { DAY_CHIPS, EVERY_DAY, formatAmount, parseAmount } from "@/lib/checklist";
import { cn } from "@/lib/cn";
import { positionIdFor } from "@/lib/sector-pack";
import type { BranchDto, ChecklistDto, ChecklistItemInput, PositionDto, SectorPackDto } from "@/lib/types";
import {
  Alert, Button, Checkbox, Field, IconButton, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select,
} from "@/components/ui";

type Row = { key: number; text: string; kind: number; unit: string; min: string; max: string };
type Repeat = "none" | "daily" | "days";

const WHO: Record<number, string> = {
  0: "Günün ilk vardiyasındakilere düşer.",
  1: "Günün son vardiyasındakilere düşer.",
  2: "O saatte vardiyada olanlara düşer.",
};
const DEFAULT_DUE: Record<number, string> = {
  0: "Boş bırakırsan ilk vardiya başladıktan 1 saat sonra.",
  1: "Boş bırakırsan son vardiya bitince.",
  2: "Boş bırakırsan son vardiya bitince ve o gün çalışan herkese düşer.",
};

let nextKey = 0;
const num = (n: number | null | undefined) => (n == null ? "" : formatAmount(n, null));
const row = (i?: ChecklistItemInput): Row =>
  ({ key: nextKey++, text: i?.text ?? "", kind: i?.kind ?? 0, unit: i?.unit ?? "", min: num(i?.min), max: num(i?.max) });

// Şablon oluştur / düzenle: maddeler + ne zaman ve kime düşeceği.
export default function ChecklistForm({
  editing,
  branches,
  positions,
  currentBranchId,
  allBranches,
  presets,
  onSaved,
  onClose,
}: {
  editing: ChecklistDto | null;
  branches: BranchDto[];
  positions: PositionDto[];
  currentBranchId: string;
  allBranches: boolean; // sahip: "bütün şubeler" seçebilir
  presets: SectorPackDto["lists"]; // alanın hazır listeleri; okunamadıysa boş
  onSaved: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<number>(editing?.type ?? 0);
  const [repeat, setRepeat] = useState<Repeat>(!editing || editing.days === EVERY_DAY ? "daily" : editing.days === 0 ? "none" : "days");
  const [days, setDays] = useState(editing && editing.days !== 0 ? editing.days : EVERY_DAY);
  const [positionId, setPositionId] = useState(editing?.positionId ?? "");
  const [branchId, setBranchId] = useState(editing ? editing.branchId ?? "" : allBranches ? "" : currentBranchId);
  const [dueTime, setDueTime] = useState(editing?.dueTime?.slice(0, 5) ?? "");
  const [notifyMissed, setNotifyMissed] = useState(editing?.notifyMissed ?? true);
  const [inLogbook, setInLogbook] = useState(editing?.inLogbook ?? false);
  const [rows, setRows] = useState<Row[]>(() => (editing ? editing.items.map((i) => row(i)) : [row()]));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (key: number, change: Partial<Row>) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const untouched = !editing && rows.every((r) => !r.text.trim());
  const canShare = allBranches || editing?.branchId === null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const filled = rows.filter((r) => r.text.trim());
    const bad = filled.find((r) => r.kind === 1 && [r.min, r.max].some((v) => v.trim() && parseAmount(v) === null));
    if (bad) return setError(`${bad.text.trim()}: sınırı sayı olarak yaz, örneğin 4,5.`);
    const items = filled.map((r) => ({
      text: r.text.trim(),
      kind: r.kind,
      unit: r.kind === 1 ? r.unit.trim() || null : null,
      min: r.kind === 1 ? parseAmount(r.min) : null,
      max: r.kind === 1 ? parseAmount(r.max) : null,
    }));
    const mask = repeat === "none" ? 0 : repeat === "daily" ? EVERY_DAY : days;
    if (items.length === 0) return setError("En az bir madde yaz.");
    if (repeat === "days" && mask === 0) return setError("En az bir gün seç.");
    setSaving(true);
    setError(null);
    const payload = {
      name: name.trim(), type, items, days: mask,
      branchId: branchId || null, positionId: positionId || null,
      dueTime: dueTime ? `${dueTime}:00` : null, notifyMissed, inLogbook,
    };
    try {
      if (editing) await updateChecklist(editing.id, payload);
      else await createChecklist(payload);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Liste kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Listeyi düzenle" : "Yeni liste"} size="xl" onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
        <ModalBody>
          {error && (
            <Alert tone="danger" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}
          {untouched && presets.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink-soft">Hazır listeden başla</p>
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <Button
                    key={p.name}
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setName(p.name);
                      setType(p.type);
                      setPositionId(positionIdFor(positions, p.position));
                      setInLogbook(p.inLogbook);
                      setRepeat(p.days === EVERY_DAY ? "daily" : p.days === 0 ? "none" : "days");
                      setDays(p.days || EVERY_DAY);
                      setRows(p.items.map((i) => row(i)));
                    }}
                  >
                    {p.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Liste adı" htmlFor="tpl-name">
              <Input id="tpl-name" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Tür" htmlFor="tpl-type">
              <Select id="tpl-type" value={type} onChange={(e) => setType(Number(e.target.value))}>
                <option value={0}>Açılış</option>
                <option value={1}>Kapanış</option>
                <option value={2}>Gün içi</option>
              </Select>
            </Field>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Maddeler</legend>
            {rows.map((r, index) => (
              <div key={r.key} className="flex items-start gap-2">
                <span className="w-5 pt-2.5 text-right text-xs tabular-nums text-faint">{index + 1}</span>
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <Input
                    aria-label={`Madde ${index + 1}`}
                    maxLength={500}
                    value={r.text}
                    onChange={(e) => patch(r.key, { text: e.target.value })}
                  />
                  <Select
                    aria-label={`Madde ${index + 1}: nasıl kapanır`}
                    wrapperClassName="w-36"
                    value={r.kind}
                    onChange={(e) => patch(r.key, { kind: Number(e.target.value) })}
                  >
                    <option value={0}>İşaretle</option>
                    <option value={1}>Sayı yaz</option>
                    <option value={2}>Fotoğraf çek</option>
                  </Select>
                  {r.kind === 1 && (
                    <div className="grid max-w-md grid-cols-3 gap-2 sm:col-span-2">
                      {([["unit", "Birim", 10], ["min", "En az", 12], ["max", "En çok", 12]] as const).map(([field, label, maxLength]) => (
                        <label key={field} className="text-xs text-muted">
                          {label}
                          <Input
                            aria-label={`Madde ${index + 1}: ${label.toLocaleLowerCase("tr")}`}
                            className="mt-1"
                            maxLength={maxLength}
                            value={r[field]}
                            onChange={(e) => {
                              const v = e.target.value;
                              // İlk sınır yazılınca liste deftere de alınır; istenmezse kutu kapatılır.
                              if (field !== "unit" && v && rows.every((x) => !x.min && !x.max)) setInLogbook(true);
                              patch(r.key, { [field]: v });
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                <IconButton
                  type="button"
                  label={`Madde ${index + 1}: sil`}
                  disabled={rows.length === 1}
                  onClick={() => setRows((cur) => cur.filter((x) => x.key !== r.key))}
                >
                  <X />
                </IconButton>
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" leftIcon={<Plus />} onClick={() => setRows((cur) => [...cur, row()])}>
              Madde ekle
            </Button>
            {rows.some((r) => r.kind === 1) && (
              <p className="text-xs text-muted">
                Ölçüm sınırın dışına çıkarsa yöneticiye haber gider, iş durmaz. Doğru değerleri sen ya da danışmanın belirler; boş bırakırsan uyarı çıkmaz.
              </p>
            )}
          </fieldset>

          <div className="space-y-4 border-t border-line pt-4">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink-soft">Tekrar</p>
              <SegmentedControl<Repeat>
                label="Tekrar"
                value={repeat}
                onChange={(v) => { setRepeat(v); if (v === "days" && days === EVERY_DAY) setDays(0); }}
                options={[
                  { value: "daily", label: "Her gün" },
                  { value: "days", label: "Seçtiğim günler" },
                  { value: "none", label: "Elle başlat" },
                ]}
              />
              <p className="mt-1.5 text-xs text-muted">
                {repeat === "none" ? "Liste kendiliğinden açılmaz, biri başlatınca görünür." : `Kendiliğinden açılır. ${WHO[type]} Vardiyası olmayan günde açılmaz.`}
              </p>
            </div>

            {repeat === "days" && (
              <div role="group" aria-label="Günler" className="grid grid-cols-7 gap-1.5">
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
            )}

            {repeat !== "none" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Kime" htmlFor="tpl-position" hint="Seçtiğin pozisyon o gün yoksa ekipteki herkese düşer.">
                  <Select id="tpl-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
                    <option value="">Bütün pozisyonlar</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Bitirme saati" htmlFor="tpl-due" optional hint={DEFAULT_DUE[type]}>
                  <Input id="tpl-due" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
                </Field>
              </div>
            )}

            {branches.length > 1 && (
              <Field label="Şube" htmlFor="tpl-branch">
                <Select id="tpl-branch" wrapperClassName="sm:max-w-xs" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  {canShare && <option value="">Bütün şubeler</option>}
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </Field>
            )}

            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
              <Checkbox checked={inLogbook} onChange={(e) => setInLogbook(e.target.checked)} />
              <span>
                Hijyen defterine yaz
                <span className="block text-xs text-muted">Ay sonunda yazdırabilirsin. Dünden eski kayıt değiştirilemez.</span>
              </span>
            </label>

            {repeat !== "none" && (
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
                <Checkbox checked={notifyMissed} onChange={(e) => setNotifyMissed(e.target.checked)} />
                <span>
                  Bitmezse yöneticiye haber ver
                  <span className="block text-xs text-muted">Bitirme saatinden yarım saat sonra, bir kez.</span>
                </span>
              </label>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            Kaydet
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
