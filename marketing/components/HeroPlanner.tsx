"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import clsx from "clsx";
import { Check, CircleAlert, CircleCheck, RotateCcw, X } from "lucide-react";
import { PanelFrame } from "./product";
import { PEOPLE } from "./product/parts";
import WeekGrid, { blockOf } from "./product/WeekGrid";
import { DAYS, INITIAL, OPEN_ID, TODAY, check, clock, type Shift } from "./planner";

// Kahraman sahnesi: gerçek çizelgenin denenebilir hâli. Fareyle sürükle ya da dokun/Enter ile seçip günü ve
// kişiyi değiştir; uyarılar gerçek kurallarla çıkar. Hiçbir şey kaydedilmez. Çizelge ekrana oturunca bir kez
// kendini gösterir (açık vardiya Selin'e gider, hafta yayınlanır); ilk dokunuşta gösterim durur.

type Note = { tone: "ok" | "warn" | "block"; text: string };
type Spot = { who: string | null; day: number };
type Drag = { shift: Shift; el: HTMLElement; x: number; y: number; on: boolean };

const DEMO_WHO = "Selin Arslan";
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const btn = "inline-flex h-8 items-center justify-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors";

export default function HeroPlanner() {
  const [shifts, setShifts] = useState<Shift[]>(INITIAL);
  const [selected, setSelected] = useState<number | null>(null);
  const [lifted, setLifted] = useState<number | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const [day, setDay] = useState<number>(TODAY); // dar ekranda görünen gün
  const [touched, setTouched] = useState(false);
  const [published, setPublished] = useState(false);
  const [sweeps, setSweeps] = useState(0);
  const [note, setNote] = useState<Note | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const flip = useRef<{ id: number; from: DOMRect } | null>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const demo = useRef<"waiting" | "running" | "done">("waiting");

  const current = shifts.find((s) => s.id === selected) ?? null;
  const intro = !touched && shifts === INITIAL; // ilk değişiklikten sonra kutular yeniden "yerine oturmaz"
  const cardOf = (id: number) =>
    [...(root.current?.querySelectorAll<HTMLElement>(`[data-shift="${id}"]`) ?? [])].find((el) => el.offsetParent !== null) ?? null;

  // Yeri değişen vardiya eski yerinden yenisine kayar (FLIP).
  useLayoutEffect(() => {
    const move = flip.current;
    flip.current = null;
    const el = move && cardOf(move.id);
    if (!move || !el || reduced()) return;
    const to = el.getBoundingClientRect();
    const dx = move.from.left - to.left;
    const dy = move.from.top - to.top;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 20 }, { transform: "none", zIndex: 20 }], {
      duration: Math.min(460, 200 + distance * 0.5),
      easing: EASE,
    });
  }, [shifts, lifted]);

  function change(id: number, patch: Partial<Spot>) {
    const old = shifts.find((s) => s.id === id);
    if (!old) return;
    const next = { ...old, ...patch };
    const from = cardOf(id)?.getBoundingClientRect();
    if (from) flip.current = { id, from };
    if (next.day === old.day && next.who === old.who) return;
    const result = check(shifts, next);
    if (result.block) {
      setNote({ tone: "block", text: result.block });
      return;
    }
    setShifts((list) => list.map((s) => (s.id === id ? next : s)));
    setPublished(false);
    if (next.day !== old.day) setDay(next.day);
    setNote(
      result.warnings.length
        ? { tone: "warn", text: result.warnings.join(" ") }
        : { tone: "ok", text: `${next.who ?? "Açık vardiya"}, ${DAYS[next.day].long} ${clock(next.from)}–${clock(next.to)}. Uyarı yok.` },
    );
  }

  function publish() {
    const people = new Set(shifts.map((s) => s.who).filter(Boolean)).size;
    setPublished(true);
    setSweeps((n) => n + 1);
    setNote({ tone: "ok", text: `Gerçek panelde ${people} kişiye bildirim giderdi. Bu deneme kaydedilmez.` });
  }

  function reset() {
    setShifts(INITIAL);
    setSelected(null);
    setNote(null);
    setPublished(false);
    setDay(TODAY);
  }

  // ── Fareyle sürükleme: kart imleci izler, bırakınca hücresine oturur ──
  function lift(e: ReactPointerEvent<HTMLElement>, shift: Shift) {
    if (e.pointerType === "touch" || e.button !== 0) return;
    drag.current = { shift, el: e.currentTarget, x: e.clientX, y: e.clientY, on: false };
    dragged.current = false;
  }

  const drop = useRef<(id: number, spot: Spot) => void>(change);
  useEffect(() => {
    drop.current = change;
  });

  useEffect(() => {
    const spotAt = (x: number, y: number): Spot | null => {
      const cell = document.elementsFromPoint(x, y).find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset.day !== undefined);
      return cell && root.current?.contains(cell) ? { who: cell.dataset.who || null, day: Number(cell.dataset.day) } : null;
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.on) {
        if (Math.hypot(dx, dy) < 5) return;
        d.on = true;
        dragged.current = true;
        setLifted(d.shift.id);
        setSelected(null);
      }
      d.el.style.transform = `translate(${dx}px, ${dy}px)`;
      const spot = spotAt(e.clientX, e.clientY);
      setOver((o) => (o?.who === spot?.who && o?.day === spot?.day ? o : spot));
    };
    const end = (cancel: boolean, x = 0, y = 0) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.on) return;
      const spot = cancel ? null : spotAt(x, y);
      drop.current(d.shift.id, spot ?? { who: d.shift.who, day: d.shift.day });
      d.el.style.transform = "";
      setLifted(null);
      setOver(null);
    };
    const up = (e: PointerEvent) => end(false, e.clientX, e.clientY);
    const cancel = () => end(true);
    const key = (e: KeyboardEvent) => e.key === "Escape" && end(true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // ── Tek seferlik gösterim ──
  function stopDemo() {
    setTouched(true);
    if (demo.current !== "done") {
      demo.current = "done";
      if (hand.current) hand.current.style.opacity = "0";
      const card = cardOf(OPEN_ID);
      if (card) card.style.cssText = "";
      setLifted(null);
      setOver(null);
    }
  }

  useEffect(() => {
    const box = root.current;
    const pointer = hand.current;
    if (!box || !pointer || reduced()) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, run: () => void) => timers.push(setTimeout(() => demo.current === "running" && run(), ms));

    function play() {
      const card = cardOf(OPEN_ID);
      const cell = box!.querySelector<HTMLElement>(`[data-who="${DEMO_WHO}"][data-day="6"]`);
      const button = box!.querySelector<HTMLElement>("[data-publish]");
      if (!card || !cell?.offsetParent || !button) return; // dar ekran: gün listesi görünür, gösterim yok
      demo.current = "running";
      const home = box!.getBoundingClientRect();
      const a = card.getBoundingClientRect();
      const b = cell.getBoundingClientRect();
      const c = button.getBoundingClientRect();
      const go = (x: number, y: number, ms: number) => {
        pointer!.style.setProperty("--t", `${ms}ms`);
        pointer!.style.transform = `translate(${x - home.left}px, ${y - home.top}px)`;
      };
      const [gx, gy] = [a.left + a.width * 0.6, a.top + a.height * 0.6];
      const [dx, dy] = [b.left + 3 - a.left, b.top + 3 - a.top];
      go(gx - 150, gy + 170, 0);
      after(60, () => {
        pointer!.style.opacity = "1";
        go(gx, gy, 700);
      });
      after(820, () => {
        pointer!.dataset.down = "";
        setLifted(OPEN_ID);
        setOver({ who: DEMO_WHO, day: 6 });
        card.style.transition = "transform 800ms cubic-bezier(0.6, 0, 0.2, 1)";
        card.style.transform = `translate(${dx}px, ${dy}px)`;
        go(gx + dx, gy + dy, 800);
      });
      after(1700, () => {
        delete pointer!.dataset.down;
        drop.current(OPEN_ID, { who: DEMO_WHO, day: 6 });
        card.style.cssText = "";
        setLifted(null);
        setOver(null);
      });
      after(2100, () => go(c.left + c.width / 2, c.top + c.height / 2, 800));
      after(3000, () => {
        pointer!.dataset.down = "";
        button.click();
      });
      after(3250, () => {
        delete pointer!.dataset.down;
        pointer!.style.opacity = "0";
        demo.current = "done";
      });
    }

    let start: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      if (demo.current !== "waiting") return;
      const r = box.getBoundingClientRect();
      const settled = r.top < window.innerHeight * 0.32 && r.bottom > window.innerHeight * 0.45;
      clearTimeout(start);
      if (settled) start = setTimeout(() => demo.current === "waiting" && play(), 450);
    };
    window.addEventListener("scroll", watch, { passive: true });
    return () => {
      window.removeEventListener("scroll", watch);
      clearTimeout(start);
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div
      ref={root}
      className="relative"
      onPointerDownCapture={stopDemo}
      onKeyDownCapture={stopDemo}
      onKeyDown={(e) => e.key === "Escape" && setSelected(null)}
    >
      <PanelFrame active="Çizelge" interactive label="Denenebilir haftalık çizelge, örnek veri">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[15px] font-semibold leading-tight text-[#1c1713]">Çizelge</p>
            <p className="mt-0.5 text-[11px] text-muted">7–13 Aralık, örnek veri</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={reset} className={clsx(btn, "h-11 border border-[#d6cec3] bg-white text-[#3a322b] hover:bg-foam md:h-8")}>
              <RotateCcw className="size-3" aria-hidden="true" /> Sıfırla
            </button>
            <button type="button" data-publish="" onClick={publish} className={clsx(btn, "h-11 bg-[#2e1e16] text-[#fbf4ea] hover:bg-espresso md:h-8")}>
              {published && <Check className="size-3" aria-hidden="true" />}
              {published ? "Yayınlandı" : "Haftayı yayınla"}
            </button>
          </div>
        </div>

        <div className={clsx("relative select-none", lifted === null && "overflow-clip rounded-lg")}>
          {sweeps > 0 && <span key={sweeps} aria-hidden="true" className="publish-sweep" />}
          <WeekGrid
            shifts={shifts}
            day={day}
            cellProps={(who, di) => ({
              "data-day": di,
              "data-who": who ?? "",
              className: clsx(over && over.who === who && over.day === di && "bg-crema/25! inset-ring-2 inset-ring-crema"),
            })}
            dayStrip={
              <div role="group" aria-label="Gün seç" className="grid grid-cols-7 gap-1">
                {DAYS.map((d, i) => (
                  <button
                    key={d.n}
                    type="button"
                    aria-pressed={i === day}
                    aria-label={`${d.long} ${d.n} Aralık`}
                    onClick={() => setDay(i)}
                    className={clsx("rounded-lg py-1.5 text-center text-[11px] transition-colors", i === day ? "bg-[#2e1e16] text-white" : "text-muted hover:bg-foam")}
                  >
                    {d.short}
                    <span className={clsx("block text-[14px] font-semibold leading-5 tabular-nums", i !== day && "text-[#1c1713]")}>{d.n}</span>
                  </button>
                ))}
              </div>
            }
            renderShift={(s, where) => (
              <button
                type="button"
                data-shift={s.id}
                aria-pressed={selected === s.id}
                aria-label={`${s.who ?? `Açık vardiya, ${s.pos}`}, ${DAYS[s.day].long} ${clock(s.from)}–${clock(s.to)}`}
                onPointerDown={(e) => lift(e, s)}
                onClick={() => {
                  if (dragged.current) {
                    dragged.current = false;
                    return;
                  }
                  setSelected(selected === s.id ? null : s.id);
                }}
                className={clsx(
                  "relative block w-full rounded-md outline-offset-1!",
                  where === "cell" && (lifted === s.id ? "z-20 cursor-grabbing shadow-[0_10px_24px_-8px_rgb(36_23_15/0.55)]" : "cursor-grab"),
                  selected === s.id && "ring-2 ring-crema ring-offset-1",
                  intro && lifted !== s.id && "anim-slot",
                )}
                style={!intro ? undefined : ({ "--d": `${520 + s.day * 90}ms` } as CSSProperties)}
              >
                {blockOf(s, where)}
              </button>
            )}
          />
        </div>

        {/* Seçili vardiya: dokunma ve klavye yolu (sürüklemenin eşdeğeri) */}
        <div className="mt-2 rounded-lg border border-line bg-white p-2.5">
          {current ? (
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <p className="text-[12px] font-semibold text-[#1c1713] lg:w-36">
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
                  // 16px altı yazıda iOS seçime dokununca sayfayı büyütür.
                  className="h-11 min-w-0 flex-1 rounded-md border border-[#d6cec3] bg-white px-2 text-base text-[#1c1713] md:h-8 md:text-xs"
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
              <span className="hidden sm:inline">Dene: bir vardiyayı başka güne ya da başka birine sürükle. Elif&apos;e bir vardiya daha ver.</span>
              <span className="sm:hidden">Dene: bir vardiyaya dokun, gününü ve kişisini değiştir.</span>
            </p>
          )}
          <p
            role={touched ? "status" : undefined}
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
      </PanelFrame>

      <span ref={hand} aria-hidden="true" className="demo-hand">
        <svg width="30" height="30" viewBox="0 0 24 24">
          <path d="M4 3.5 19.5 12l-6.8 1.7L9.4 20 4 3.5Z" fill="#170e08" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}
