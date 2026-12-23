"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import clsx from "clsx";
import { Check, CircleAlert, CircleCheck, RotateCcw, UserSearch, X } from "lucide-react";
import { PanelFrame } from "./product";
import { PEOPLE } from "./product/parts";
import WeekGrid, { blockOf } from "./product/WeekGrid";
import { HandIcon } from "./product/Hand";
import CoverList, { type Cover } from "./hero/CoverList";
import StaffPhone, { type Phone } from "./hero/StaffPhone";
import StoryRail, { CHAPTERS } from "./hero/StoryRail";
import { COVER_ID, DAYS, EXTRA_ID, INITIAL, OPEN_ID, TODAY, check, clock, type Shift } from "./planner";

// Kahraman sahnesi: gerçek çizelgenin denenebilir hâli. Fareyle sürükle ya da dokun/Enter ile seçip günü ve
// kişiyi değiştir; uyarılar gerçek kurallarla çıkar. Hiçbir şey kaydedilmez. Çizelge ekrana oturunca imleç bir kez
// dört bölümlük hikâyeyi oynar (hero/StoryRail) ve gerçek düğmelere basar; çizelgeye dokununca durur.

type Note = { tone: "ok" | "warn" | "block"; text: string; id?: number };
type Spot = { who: string | null; day: number };
type Drag = { shift: Shift; el: HTMLElement; x: number; y: number; on: boolean };

const DEMO_WHO = "Selin Arslan"; // açık vardiyayı alan
const FULL_WHO = "Elif Şahin"; // fazladan vardiyayla 45 saati aşan
const PHONE_WHO = "Deniz Koç"; // telefonu görünen, Hakan'ın yerine gelen
const FILLED = INITIAL.map((s) => (s.id === OPEN_ID ? { ...s, who: DEMO_WHO } : s));
const STOPPED = Symbol("durdu");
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
  const [cover, setCover] = useState<Cover | null>(null);
  const [phone, setPhone] = useState<Phone | null>(null);
  const [chapter, setChapter] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [wide, setWide] = useState(true); // haftanın tamamı mı, tek gün mü görünüyor

  const root = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const flip = useRef<{ id: number; from: DOMRect } | null>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const popover = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLParagraphElement>(null);
  const run = useRef(0); // her oynatma yeni numara alır; numarası eskiyen durur
  const seen = useRef(false);
  const begun = useRef(false);

  const current = shifts.find((s) => s.id === selected) ?? null;
  const intro = !touched && chapter < 0 && shifts === INITIAL; // ilk değişiklikten sonra kutular yeniden "yerine oturmaz"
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

  // Uyarı balonu ve "yerine bul" listesi vardiyanın yanında durur. Yerleşim ölçüleriyle bulunur: çizelge yatıkken de doğru.
  const warned = note && note.tone !== "ok" && note.id !== undefined && (wide || playing) ? note.id : null;
  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const spot = (id: number) => {
      const card = cardOf(id);
      if (!card) return null;
      let [x, y] = [0, 0];
      for (let el: HTMLElement | null = card; el && el !== box; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft;
        y += el.offsetTop;
      }
      return { x, y, w: card.offsetWidth, h: card.offsetHeight };
    };
    const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
    const tip = bubble.current;
    const a = warned !== null && tip ? spot(warned) : null;
    if (a && tip) {
      tip.style.left = `${clamp(a.x + a.w / 2 - tip.offsetWidth / 2, 8, box.offsetWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${a.y - tip.offsetHeight - 8}px`;
    }
    const list = popover.current;
    const b = cover && list ? spot(cover.shift.id) : null;
    if (b && list) {
      const top = wide ? b.y + b.h - list.offsetHeight + 40 : 236; // dar ekranda bildirimin hemen altı
      list.style.left = wide ? `${b.x - list.offsetWidth - 10}px` : "";
      list.style.top = `${clamp(top, 48, Math.max(48, box.offsetHeight - list.offsetHeight - 8))}px`;
    }
  }, [warned, note, cover, wide, day, shifts]);

  function change(id: number, patch: Partial<Spot>, live = false) {
    const old = shifts.find((s) => s.id === id);
    if (!old) return;
    const next = { ...old, ...patch };
    const from = cardOf(id)?.getBoundingClientRect();
    if (from) flip.current = { id, from };
    if (next.day === old.day && next.who === old.who) return;
    const result = check(shifts, next);
    if (result.block) {
      setNote({ tone: "block", text: result.block, id });
      return;
    }
    setShifts((list) => list.map((s) => (s.id === id ? next : s)));
    setCover(null);
    if (!live) {
      setPublished(false);
      setPhone(null);
    }
    if (next.day !== old.day) setDay(next.day);
    setNote(
      result.warnings.length
        ? { tone: "warn", text: result.warnings.join(" "), id }
        : { tone: "ok", text: `${next.who ?? "Açık vardiya"}, ${DAYS[next.day].long} ${clock(next.from)}–${clock(next.to)}. Uyarı yok.` },
    );
  }

  function publish() {
    const people = new Set(shifts.map((s) => s.who).filter(Boolean)).size;
    setPublished(true);
    setSelected(null);
    setCover(null);
    setPhone({ who: PHONE_WHO, view: "week" });
    setSweeps((n) => n + 1);
    setNote({ tone: "ok", text: `Gerçek panelde ${people} kişiye bildirim giderdi. Bu deneme kaydedilmez.` });
  }

  // ── Yerine kişi bul: seç, sor, telefondan yanıtla ──
  function openCover(id: number) {
    const shift = shifts.find((s) => s.id === id);
    if (!shift) return;
    if (!published) {
      setNote({ tone: "warn", text: "Taslak vardiya ekibe sorulmaz. Önce haftayı yayınla.", id });
      return;
    }
    setSelected(null);
    setPhone(null);
    setNote(null);
    setCover({ shift, picked: [], declined: [], asked: false });
  }

  const toggle = (name: string) =>
    setCover((c) => c && { ...c, picked: c.picked.includes(name) ? c.picked.filter((n) => n !== name) : [...c.picked, name] });

  function ask() {
    if (!cover?.picked.length) return;
    setCover({ ...cover, asked: true });
    setPhone({ who: cover.picked[0], view: "ask", shift: cover.shift });
  }

  function answer(yes: boolean) {
    if (!cover || !phone) return;
    if (yes) {
      change(cover.shift.id, { who: phone.who }, true);
      setPhone({ who: phone.who, view: "mine", shift: cover.shift });
      return;
    }
    const picked = cover.picked.filter((n) => n !== phone.who);
    setCover({ ...cover, picked, declined: [...cover.declined, phone.who], asked: picked.length > 0 });
    setPhone(picked.length ? { who: picked[0], view: "ask", shift: cover.shift } : null);
  }

  function reset() {
    setShifts(INITIAL);
    setSelected(null);
    setCover(null);
    setPhone(null);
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

  const api = useRef({ change, openCover });
  useEffect(() => {
    api.current = { change, openCover };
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
      api.current.change(d.shift.id, spot ?? { who: d.shift.who, day: d.shift.day });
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

  // ── Hikâye ──
  function halt() {
    run.current += 1;
    begun.current = true;
    setPlaying(false);
    if (hand.current) {
      hand.current.style.opacity = "0";
      delete hand.current.dataset.down;
    }
    root.current?.querySelectorAll<HTMLElement>("[data-shift]").forEach((el) => {
      if (!drag.current?.on) el.style.transform = el.style.transition = "";
    });
    setLifted(null);
    setOver(null);
  }

  /** Bölümün başlangıç hâli: her bölüm tek başına da oynatılabilir. */
  function stage(k: number) {
    setShifts((list) => (k === 0 ? (list === INITIAL ? list : [...INITIAL]) : FILLED));
    setPublished(k === 3);
    setSelected(null);
    setCover(null);
    setPhone(k === 3 ? { who: PHONE_WHO, view: "week" } : null);
    setNote(null);
    setDay([6, 3, TODAY, 5][k]);
    setChapter(k);
  }

  async function play(from: number) {
    const box = root.current;
    const pointer = hand.current;
    if (!box || !pointer) return;
    const me = ++run.current;
    begun.current = true;
    setPlaying(true);

    // Ekrandan çıkınca bekler, çizelgeye dokununca biter.
    const wait = (ms: number) =>
      new Promise<void>((ok, stop) => {
        const tick = () => {
          if (run.current !== me) stop(STOPPED);
          else if (seen.current) ok();
          else setTimeout(tick, 200);
        };
        setTimeout(tick, ms);
      });
    const find = (q: string) => [...box.querySelectorAll<HTMLElement>(q)].find((el) => el.getClientRects().length > 0) ?? null;
    const spot = (el: HTMLElement, fx = 0.55, fy = 0.6) => {
      const home = box.getBoundingClientRect();
      const k = home.width / box.offsetWidth;
      const q = el.getBoundingClientRect();
      return { x: (q.left - home.left + q.width * fx) / k, y: (q.top - home.top + q.height * fy) / k };
    };
    const go = (p: { x: number; y: number }, ms: number) => {
      pointer.style.setProperty("--t", `${ms}ms`);
      pointer.style.transform = `translate(${p.x}px, ${p.y}px)`;
    };
    const press = async (el: HTMLElement | null, act: () => void, ms = 750) => {
      if (!el) return;
      go(spot(el), ms);
      await wait(ms + 80);
      pointer.dataset.down = "";
      await wait(140);
      act();
      delete pointer.dataset.down;
      await wait(120);
    };
    const click = (q: string, ms?: number) => {
      const el = find(q);
      return press(el, () => el?.click(), ms);
    };
    /** Geniş ekranda kartı sürükler; tek gün görünürken karta dokunup kişiyi değiştirir. */
    const give = async (id: number, to: Spot) => {
      const card = cardOf(id);
      const cell = find(`[data-who="${to.who}"][data-day="${to.day}"]`);
      if (!card) return;
      if (!cell) return press(card, () => api.current.change(id, to));
      const a = spot(card, 0, 0);
      const b = spot(cell, 0, 0);
      const grab = spot(card);
      const [dx, dy] = [b.x + 3 - a.x, b.y + 3 - a.y];
      go(grab, 700);
      await wait(780);
      pointer.dataset.down = "";
      setLifted(id);
      setOver(to);
      card.style.transition = "transform 800ms cubic-bezier(0.6, 0, 0.2, 1)";
      card.style.transform = `translate(${dx}px, ${dy}px)`;
      go({ x: grab.x + dx, y: grab.y + dy }, 800);
      await wait(880);
      delete pointer.dataset.down;
      api.current.change(id, to);
      card.style.transform = card.style.transition = "";
      setLifted(null);
      setOver(null);
      await wait(120);
    };

    try {
      go({ x: box.offsetWidth * 0.6, y: box.offsetHeight * 0.8 }, 0);
      for (let k = from; k < CHAPTERS.length; k++) {
        stage(k);
        await wait(k === from ? 350 : 500);
        pointer.style.opacity = "1";
        if (k === 0) {
          await give(OPEN_ID, { who: DEMO_WHO, day: 6 });
          await wait(1300);
        } else if (k === 1) {
          const back = { who: "Emre Doğan", day: 3 };
          await give(EXTRA_ID, { who: FULL_WHO, day: 3 });
          await wait(2100);
          await give(EXTRA_ID, back);
          await wait(700);
        } else if (k === 2) {
          await click("[data-publish]", 900);
          await wait(2600);
        } else {
          await press(cardOf(COVER_ID), () => api.current.openCover(COVER_ID), 900);
          await wait(1000);
          await click(`[data-pick="${PHONE_WHO}"]`, 500);
          await click("[data-ask]", 450);
          await wait(1100);
          await click("[data-answer]", 900);
          await wait(1800);
        }
      }
      pointer.style.opacity = "0";
      setPlaying(false);
    } catch (e) {
      if (e !== STOPPED) throw e;
    }
  }

  function pick(k: number) {
    if (playing && k === chapter) return halt();
    halt();
    if (!reduced()) return void play(k);
    // Hareket kapalı: bölümün sonu doğrudan görünür.
    stage(k);
    if (k === 0) setShifts(FILLED);
    if (k === 1) {
      const next = { ...FILLED.find((s) => s.id === EXTRA_ID)!, who: FULL_WHO };
      setShifts(FILLED.map((s) => (s.id === EXTRA_ID ? next : s)));
      setNote({ tone: "warn", text: check(FILLED, next).warnings.join(" "), id: EXTRA_ID });
    }
    if (k === 2) publish();
    if (k === 3) {
      const shift = FILLED.find((s) => s.id === COVER_ID)!;
      setShifts(FILLED.map((s) => (s.id === COVER_ID ? { ...s, who: PHONE_WHO } : s)));
      setPhone({ who: PHONE_WHO, view: "mine", shift });
    }
  }

  function takeOver() {
    setTouched(true);
    if (playing || !begun.current) halt();
  }

  const start = useRef(play);
  useEffect(() => {
    start.current = play;
  });

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      const q = box.getBoundingClientRect();
      seen.current = q.top < window.innerHeight * 0.75 && q.bottom > window.innerHeight * 0.3;
      if (begun.current || reduced()) return;
      const settled = q.top < window.innerHeight * 0.3 && q.bottom > window.innerHeight * 0.45;
      clearTimeout(timer);
      if (settled) timer = setTimeout(() => !begun.current && void start.current(0), 450);
    };
    const size = new ResizeObserver(() => setWide(Boolean(box.querySelector<HTMLElement>("[data-day]")?.offsetParent)));
    size.observe(box);
    watch();
    window.addEventListener("scroll", watch, { passive: true });
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", watch);
      clearTimeout(timer);
      run.current += 1;
    };
  }, []);

  return (
    <>
    <StoryRail chapter={chapter} playing={playing} onPick={pick} />
    <div
      ref={root}
      className="relative"
      onPointerDownCapture={takeOver}
      onKeyDownCapture={(e) => e.key !== "Tab" && takeOver()}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        setSelected(null);
        setCover(null);
      }}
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

        {/* Günlerin kişi sayısı değişse de altındaki sayfa oynamasın. */}
        <div className={clsx("relative select-none", !wide && "min-h-[36rem]", lifted === null && "overflow-clip rounded-lg")}>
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
        <div className="mt-2 min-h-28 rounded-lg border border-line bg-white p-2.5 md:min-h-[4.75rem]">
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
                {current.who && (
                  <button type="button" onClick={() => openCover(current.id)} className={clsx(btn, "h-11 border border-[#d6cec3] bg-white text-[#3a322b] hover:bg-foam md:h-8")}>
                    <UserSearch className="size-3.5" aria-hidden="true" /> Yerine bul
                  </button>
                )}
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
              note && warned === null ? "mt-2 border-t border-line pt-2" : "sr-only",
              note?.tone === "ok" ? "text-ok" : note?.tone === "warn" ? "text-warn-ink" : "text-[#a12e23]",
            )}
          >
            {note && (note.tone === "ok" ? <CircleCheck className="mt-px size-3.5 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />)}
            {note?.text}
          </p>
        </div>
      </PanelFrame>

      {warned !== null && (
        <p
          ref={bubble}
          key={note?.text}
          aria-hidden="true"
          className={clsx("anim-pop pointer-events-none absolute z-20 w-max max-w-60 rounded-lg px-3 py-2 font-sans text-[12px] font-medium leading-snug text-white shadow-frame", note?.tone === "warn" ? "bg-[#8a3f0a]" : "bg-[#a12e23]")}
        >
          {note?.text}
        </p>
      )}
      {cover && (
        <div ref={popover} className={clsx("absolute z-20", wide ? "w-68" : "inset-x-3")}>
          <CoverList cover={cover} shifts={shifts} onToggle={toggle} onAsk={ask} onClose={() => { setCover(null); setPhone(null); }} />
        </div>
      )}
      {phone && <StaffPhone key={phone.who} phone={phone} shifts={shifts} onAnswer={answer} />}

      <span ref={hand} aria-hidden="true" className="demo-hand">
        <HandIcon />
      </span>
    </div>
    </>
  );
}
