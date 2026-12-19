"use client";

import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, RotateCcw, X } from "lucide-react";
import { PanelFrame } from "./product";
import { BandLabel, PEOPLE, POS_BG, ShiftChip } from "./product/parts";
import { DAYS, INITIAL, band, check, clock, hours, weekHours, type Shift } from "./planner";

// Kahraman sahnesi: gerçek çizelgenin denenebilir hâli. Sürükle (fare) ya da dokun/Enter ile seç,
// günü ve kişiyi değiştir; uyarılar gerçek kurallarla çıkar. Hiçbir şey kaydedilmez.

const BANDS = ["Sabah", "Gündüz", "Akşam"];
type Note = { tone: "ok" | "warn" | "block"; text: string };
const GRID = "grid grid-cols-[54px_repeat(3,minmax(0,1fr))] lg:grid-cols-[54px_repeat(7,minmax(0,1fr))]";

export default function HeroPlanner() {
  const [shifts, setShifts] = useState<Shift[]>(INITIAL);
  const [selected, setSelected] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [first, setFirst] = useState(3); // dar ekranda görünen ilk gün
  const [touched, setTouched] = useState(false);
  const [published, setPublished] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  const current = shifts.find((s) => s.id === selected) ?? null;
  const shown = (day: number) => day >= first && day < first + 3;

  function change(id: number, patch: Partial<Shift>) {
    const old = shifts.find((s) => s.id === id);
    if (!old) return;
    const next = { ...old, ...patch };
    if (next.day === old.day && next.who === old.who) return;
    const result = check(shifts, next);
    setTouched(true);
    if (result.block) {
      setNote({ tone: "block", text: result.block });
      return;
    }
    setShifts((list) => list.map((s) => (s.id === id ? next : s)));
    setPublished(false);
    if (!shown(next.day)) setFirst(Math.min(4, Math.max(0, next.day - 1)));
    setNote(
      result.warnings.length
        ? { tone: "warn", text: result.warnings.join(" ") }
        : { tone: "ok", text: `${next.who ?? "Açık vardiya"}, ${DAYS[next.day].long} ${clock(next.from)}–${clock(next.to)}. Uyarı yok.` },
    );
  }

  function publish() {
    const people = new Set(shifts.map((s) => s.who).filter(Boolean)).size;
    setPublished(true);
    setTouched(true);
    setNote({ tone: "ok", text: `Gerçek panelde ${people} kişiye uygulama içi bildirim giderdi. Bu deneme kaydedilmez.` });
  }

  function reset() {
    setShifts(INITIAL);
    setSelected(null);
    setNote(null);
    setPublished(false);
    setFirst(3);
  }

  const btn =
    "inline-flex h-8 items-center justify-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors";

  return (
    <div onKeyDown={(e) => e.key === "Escape" && setSelected(null)}>
      <PanelFrame active="Çizelge" interactive label="Denenebilir haftalık çizelge, örnek veri">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[15px] font-semibold leading-tight text-[#1c1713]">Çizelge</p>
            <p className="mt-0.5 text-[10px] text-muted">7–13 Aralık, {shifts.length} vardiya, örnek veri</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 lg:hidden">
              <button type="button" aria-label="Önceki günler" disabled={first === 0} onClick={() => setFirst(Math.max(0, first - 1))} className={clsx(btn, "size-11 border border-[#d6cec3] bg-white disabled:opacity-40")}>
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Sonraki günler" disabled={first === 4} onClick={() => setFirst(Math.min(4, first + 1))} className={clsx(btn, "size-11 border border-[#d6cec3] bg-white disabled:opacity-40")}>
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </span>
            <button type="button" onClick={reset} className={clsx(btn, "h-11 border border-[#d6cec3] bg-white text-[#3a322b] hover:bg-foam md:h-8")}>
              <RotateCcw className="size-3" aria-hidden="true" /> Sıfırla
            </button>
            <button type="button" onClick={publish} className={clsx(btn, "h-11 bg-[#2e1e16] text-[#fbf4ea] hover:bg-espresso md:h-8")}>
              {published ? "Yayınlandı" : "Haftayı yayınla"}
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]">
          <div className={clsx(GRID, "border-b border-line")}>
            <div />
            {DAYS.map((d, i) => (
              <div key={d.n} className={clsx("items-center gap-1 border-l border-line px-2 py-1.5", i === 4 && "bg-crema-soft", shown(i) ? "flex" : "hidden lg:flex")}>
                <span className="text-[10px] text-muted">{d.short}</span>
                <span className="text-[12px] font-semibold tabular-nums text-[#1c1713]">{d.n}</span>
              </div>
            ))}
          </div>
          {BANDS.map((name, bi) => (
            <div key={name} className={clsx(GRID, bi > 0 && "border-t border-line")}>
              <div className="px-2 py-2">
                <BandLabel>{name}</BandLabel>
              </div>
              {DAYS.map((d, di) => (
                <div
                  key={d.n}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(di);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging !== null) change(dragging, { day: di });
                    setDragging(null);
                    setOver(null);
                  }}
                  className={clsx(
                    "min-h-[52px] space-y-1 border-l border-line p-1 transition-colors",
                    over === di && dragging !== null ? "bg-crema-soft" : di === 4 && "bg-crema-soft/50",
                    !shown(di) && "hidden lg:block",
                  )}
                >
                  {shifts
                    .filter((s) => s.day === di && band(s) === bi)
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        draggable
                        aria-pressed={selected === s.id}
                        aria-label={`${s.who ?? "Açık vardiya"}, ${d.long} ${clock(s.from)}–${clock(s.to)}`}
                        onClick={() => {
                          setSelected(selected === s.id ? null : s.id);
                          setTouched(true);
                        }}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", String(s.id));
                          e.dataTransfer.effectAllowed = "move";
                          setDragging(s.id);
                          setSelected(s.id);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setOver(null);
                        }}
                        className={clsx(
                          "block w-full cursor-grab rounded-md text-left transition-[translate,opacity,box-shadow] duration-150 hover:-translate-y-px active:cursor-grabbing motion-reduce:hover:translate-y-0",
                          selected === s.id && "ring-2 ring-espresso",
                          dragging === s.id && "opacity-40",
                        )}
                      >
                        <ShiftChip
                          name={s.who ?? undefined}
                          start={clock(s.from)}
                          end={clock(s.to)}
                          className={touched ? undefined : "anim-slot"}
                          style={touched ? undefined : ({ "--d": `${520 + di * 70 + bi * 25}ms` } as CSSProperties)}
                        />
                      </button>
                    ))}
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Seçili vardiya: dokunma ve klavye yolu (sürüklemenin eşdeğeri) */}
        <div className="mt-2 rounded-lg border border-line bg-white p-2.5">
          {current ? (
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <p className="text-[11px] font-semibold text-[#1c1713] lg:w-36">
                {current.who ?? "Açık vardiya"}
                <span className="block font-normal tabular-nums text-muted">
                  {clock(current.from)}–{clock(current.to)}
                </span>
              </p>
              <div role="group" aria-label="Güne taşı" className="grid grid-cols-7 gap-1 lg:flex">
                {DAYS.map((d, i) => (
                  <button
                    key={d.n}
                    type="button"
                    aria-pressed={current.day === i}
                    onClick={() => change(current.id, { day: i })}
                    className={clsx(btn, "h-11 px-0 md:h-8 lg:px-2.5", current.day === i ? "bg-espresso text-milk" : "border border-[#d6cec3] bg-white text-[#3a322b] hover:bg-foam")}
                  >
                    {d.short}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 lg:ml-auto">
                <select
                  aria-label="Kişi ata"
                  value={current.who ?? ""}
                  onChange={(e) => change(current.id, { who: e.target.value || null })}
                  className="h-11 min-w-0 flex-1 rounded-md border border-[#d6cec3] bg-white px-2 text-[12px] text-[#1c1713] md:h-8"
                >
                  <option value="">Açık vardiya</option>
                  {Object.keys(PEOPLE).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <button type="button" aria-label="Seçimi kapat" onClick={() => setSelected(null)} className={clsx(btn, "size-11 border border-[#d6cec3] bg-white md:size-8")}>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <p className="py-1 text-[12px] text-[#3a322b]">
              Deneyin: bir vardiyayı başka güne sürükle ya da üstüne dokunup günü ve kişiyi değiştir. Elif&apos;e bir vardiya daha ver.
            </p>
          )}
          <p
            role="status"
            className={clsx(
              "flex items-start gap-1.5 text-[12px] leading-snug",
              note ? "mt-2 border-t border-line pt-2" : "sr-only",
              note?.tone === "ok" ? "text-ok" : note?.tone === "warn" ? "text-warn-ink" : "text-[#a12e23]",
            )}
          >
            {note && (note.tone === "ok" ? <CircleCheck className="mt-px size-3.5 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />)}
            {note?.text}
          </p>
        </div>

        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4 lg:grid-cols-7" aria-label="Bu haftaki toplam saatler">
          {Object.entries(PEOPLE).map(([name, pos]) => {
            const h = weekHours(shifts, name);
            return (
              <li key={name} className="min-w-0">
                <span className="flex justify-between gap-1 text-[10px]">
                  <span className="truncate text-[#1c1713]">{name.split(" ")[0]}</span>
                  <span className={clsx("tabular-nums", h > 45 ? "font-semibold text-[#a12e23]" : "text-muted")}>{hours(h)}/45s</span>
                </span>
                <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-foam-2" aria-hidden="true">
                  <span
                    className={clsx("block h-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none", h > 45 ? "bg-[#a12e23]" : POS_BG[pos])}
                    style={{ transform: `scaleX(${Math.min(1, h / 45)})` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </PanelFrame>
    </div>
  );
}
