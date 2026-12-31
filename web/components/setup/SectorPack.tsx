"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { ApiClientError, applySectorPack, getSectorPack } from "@/lib/api-client";
import { repeatLabel } from "@/lib/checklist";
import { cn } from "@/lib/cn";
import { positionTone } from "@/lib/position-color";
import {
  applyBody, initialSelection, markAdded, positionLabel, sameName, selectable, selectionCount,
  type SectorSection, type SectorSelection,
} from "@/lib/sector-pack";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import type { SectorApplyResult, SectorPackDto } from "@/lib/types";
import { Alert, Badge, Button, Checkbox, Field, IconButton, Input } from "@/components/ui";
import SectorSelect from "./SectorSelect";

// Alana göre hazır pozisyon, liste, görev ve kart: baştan hepsi seçili, istemediğini çıkarırsın.
// Kurulum sihirbazı ve Hazır kurulum sayfası aynı bileşeni kullanır.
export default function SectorPack({
  initialPack,
  submitLabel,
  onDone,
  onPack,
  secondary,
}: {
  initialPack: SectorPackDto;
  submitLabel: string;
  onDone: (result: SectorApplyResult, positions: string[]) => void;
  onPack?: (pack: SectorPackDto) => void; // alan değişip yeni paket gelince
  secondary?: ReactNode; // alt satırda solda duran düğmeler
}) {
  const [pack, setPack] = useState(initialPack);
  const [type, setType] = useState(initialPack.type);
  const [custom, setCustom] = useState<string[]>([]);
  const [selection, setSelection] = useState<SectorSelection>(() => initialSelection(initialPack));
  const [open, setOpen] = useState<string[]>([]);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useReveal(error);
  const request = useRef(0);

  async function changeType(next: number) {
    const id = ++request.current;
    setType(next);
    setLoading(true);
    setError(null);
    try {
      const loaded = await getSectorPack(next);
      if (id !== request.current) return; // geç gelen eski cevap
      // Kendi yazdıkları kalır; yeni pakette aynı ad varsa paketinki geçerlidir.
      const kept = custom.filter((name) => !loaded.positions.some((p) => sameName(p.name, name)));
      setPack(loaded);
      setType(loaded.type);
      setCustom(kept);
      setSelection(initialSelection(loaded, kept));
      setOpen([]);
      onPack?.(loaded);
    } catch (err) {
      if (id !== request.current) return;
      setType(pack.type);
      setError(err instanceof ApiClientError ? err.message : "Hazır kurulum okunamadı. Tekrar dene.");
    }
    setLoading(false);
  }

  const toggle = (section: SectorSection, name: string) =>
    setSelection((cur) => ({
      ...cur,
      [section]: cur[section].includes(name) ? cur[section].filter((n) => n !== name) : [...cur[section], name],
    }));
  const toggleOpen = (key: string) => setOpen((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));

  function addPosition(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if ([...pack.positions.map((p) => p.name), ...custom].some((n) => sameName(n, name))) {
      setNameError(`"${name}" listede zaten var.`);
      return;
    }
    setCustom((cur) => [...cur, name]);
    setSelection((cur) => ({ ...cur, positions: [...cur.positions, name] }));
    setNewName("");
    setNameError(null);
  }

  async function submit() {
    const body = applyBody(pack, selection, custom);
    setSaving(true);
    setError(null);
    try {
      const result = await applySectorPack(body);
      // Eklenenler "Zaten var"a döner; çıkarılanlar çıkarılmış kalır.
      setPack(markAdded(pack, body));
      setCustom([]);
      setSelection({ positions: [], lists: [], tasks: [], cards: [] });
      setSaving(false);
      onDone(result, body.positions);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kurulum eklenemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  const section = (key: SectorSection, title: string, children: ReactNode) => {
    const all = selectable(pack, key, custom);
    const full = all.every((n) => selection[key].includes(n));
    return (
      <section aria-label={title}>
        <div className="flex min-h-12 items-center gap-2 bg-subtle px-3.5 py-1">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <span className="whitespace-nowrap text-xs tabular-nums text-muted">{selection[key].length} seçili</span>
          {all.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2 ml-auto"
              onClick={() => setSelection((cur) => ({ ...cur, [key]: full ? [] : all }))}
            >
              {full ? "Hepsini çıkar" : "Hepsini seç"}
            </Button>
          )}
        </div>
        {children}
      </section>
    );
  };

  // Liste, görev ve kart satırı: kutu + ad + meta; details verilirse açılıp kapanır.
  const row = (
    key: Exclude<SectorSection, "positions">,
    name: string,
    exists: boolean,
    meta: string | null,
    badge?: ReactNode,
    details?: ReactNode,
  ) => {
    const id = `${key}:${name}`;
    const shown = open.includes(id);
    return (
      <li key={name}>
        <div className="flex items-center gap-2 px-3.5 py-1.5">
          <label className={cn("flex min-h-10 min-w-0 flex-1 items-center gap-3 py-1", !exists && "cursor-pointer")}>
            <Checkbox checked={exists || selection[key].includes(name)} disabled={exists} onChange={() => toggle(key, name)} />
            <span className="min-w-0">
              <span className="block wrap-anywhere text-sm text-ink">{name}</span>
              {(exists || meta) && <span className="block text-xs text-muted">{exists ? "Zaten var" : meta}</span>}
              {badge && <span className="block sm:hidden">{badge}</span>}
            </span>
          </label>
          {badge && <span className="shrink-0 max-sm:hidden">{badge}</span>}
          {details && (
            <IconButton
              type="button"
              size="sm"
              label={`${name}: ${shown ? "kapat" : "içini gör"}`}
              aria-expanded={shown}
              className="-mr-2"
              onClick={() => toggleOpen(id)}
            >
              <ChevronDown className={cn("transition-transform motion-reduce:transition-none", shown && "rotate-180")} />
            </IconButton>
          )}
        </div>
        {shown && <div className="pb-3 pl-[2.625rem] pr-3.5 text-[13px] leading-5 text-ink-soft">{details}</div>}
      </li>
    );
  };

  const chip = (name: string, colorCode: string | null, exists: boolean) => {
    const on = exists || selection.positions.includes(name);
    return (
      <button
        key={name}
        type="button"
        aria-pressed={on}
        disabled={exists}
        onClick={() => toggle("positions", name)}
        className={cn(
          "flex min-h-10 max-w-full items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium transition-colors desk:min-h-9",
          exists
            ? "border-line bg-subtle text-muted"
            : on ? "border-primary bg-surface text-ink" : "border-line-strong bg-surface text-muted hover:bg-subtle",
        )}
      >
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(colorCode) }} />
        <span className="min-w-0 wrap-anywhere">{name}</span>
        {exists && <span className="text-xs font-normal">Zaten var</span>}
        {on && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <Field label="İşletmenin alanı" htmlFor="sector-type">
        <SectorSelect id="sector-type" controlSize="lg" value={type} disabled={saving} onChange={(e) => void changeType(Number(e.target.value))} />
      </Field>

      <fieldset disabled={loading || saving} className={cn("min-w-0 space-y-4 transition-opacity", loading && "opacity-60")}>
        {pack.note && <Alert tone="info">{pack.note}</Alert>}

        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
          {section("positions", "Pozisyonlar", (
            <div className="space-y-3 border-t border-line px-3.5 py-3">
              <div className="flex flex-wrap gap-2">
                {pack.positions.map((p) => chip(p.name, p.colorCode, p.exists))}
                {custom.map((name) => chip(name, null, false))}
              </div>
              <form onSubmit={addPosition}>
                <Field label="Kendi pozisyonun" htmlFor="sector-position" error={nameError}>
                  <div className="flex gap-2">
                    <Input
                      id="sector-position"
                      maxLength={100}
                      aria-invalid={nameError ? true : undefined}
                      value={newName}
                      onChange={(e) => { setNewName(e.target.value); setNameError(null); }}
                      placeholder="Örn. Müdür"
                    />
                    <Button type="submit" variant="secondary" disabled={!newName.trim()}>Ekle</Button>
                  </div>
                </Field>
              </form>
            </div>
          ))}

          {section("lists", "Kontrol listeleri", (
            <ul className="divide-y divide-line border-t border-line">
              {pack.lists.map((l) => {
                const kind = metaOr(CHECKLIST_TYPE, l.type);
                const meta = [
                  positionLabel(pack, selection, l.position),
                  repeatLabel(l.days),
                  `${l.items.length} madde`,
                  l.inLogbook && "Hijyen defterinde",
                ].filter(Boolean).join(" · ");
                return row("lists", l.name, l.exists, meta, <Badge tone={kind.tone} quiet>{kind.label}</Badge>, (
                  <ul className="list-disc space-y-1 pl-4 marker:text-faint">
                    {l.items.map((i, n) => (
                      <li key={n}>{i.text}{i.unit && <span className="text-muted"> ({i.unit} yazılır)</span>}</li>
                    ))}
                  </ul>
                ));
              })}
            </ul>
          ))}

          {section("tasks", "Favori görevler", (
            <ul className="divide-y divide-line border-t border-line">
              {pack.tasks.map((t) => row("tasks", t.title, t.exists, positionLabel(pack, selection, t.position)))}
            </ul>
          ))}

          {section("cards", "Eğitim kartları", (
            <ul className="divide-y divide-line border-t border-line">
              {pack.cards.map((c) => row(
                "cards",
                c.title,
                c.exists,
                [c.day === null ? "Sırasız" : `${c.day}. gün`, positionLabel(pack, selection, c.position)].join(" · "),
                undefined,
                <ol className="list-decimal space-y-1 pl-4 marker:text-muted">
                  {c.steps.map((s, n) => <li key={n}>{s}</li>)}
                </ol>,
              ))}
            </ul>
          ))}
        </div>
      </fieldset>

      {error && <Alert ref={errorRef} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <fieldset disabled={saving} className="flex min-w-0 flex-wrap gap-2 empty:hidden">{secondary}</fieldset>
        <Button
          type="button"
          size="lg"
          className="w-full sm:ml-auto sm:w-auto"
          loading={saving}
          disabled={loading || selectionCount(selection) === 0}
          onClick={() => void submit()}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
