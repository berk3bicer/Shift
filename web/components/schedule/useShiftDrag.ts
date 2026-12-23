"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { ShiftDto } from "@/lib/types";

// Vardiya kartını taşıma. Fare birkaç piksel kıpırdayınca, parmak basılı tutunca başlar; böylece
// tıklama düzenlemeyi açar, parmakla kaydırma sayfayı kaydırır. Hedef, imlecin altındaki
// data-drop-day hücresidir. Esc vazgeçer, Alt/Option basılıyken bırakmak kopyalar.

export type DropTarget = { userId: string | null; dayIso: string };
export type DragState = { shift: ShiftDto; width: number; copy: boolean; over: DropTarget | null };

const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const HOLD_MS = 280;
const EDGE = 72; // kenara bu kadar yaklaşınca sayfa kayar
const LABEL = 264; // taşınan kartın altındaki etiketin en geniş hali (max-w-64) + pay

const targetAt = (x: number, y: number): DropTarget | null => {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-day]");
  return cell ? { userId: cell.dataset.dropUser || null, dayIso: cell.dataset.dropDay! } : null;
};
const same = (a: DropTarget | null, b: DropTarget | null) => a?.userId === b?.userId && a?.dayIso === b?.dayIso;
const edgeSpeed = (at: number, from: number, to: number) =>
  at < from + EDGE ? -Math.min(14, (from + EDGE - at) / 5) : at > to - EDGE ? Math.min(14, (at - to + EDGE) / 5) : 0;

/** onDrop: kabul ettiyse true; false dönerse kart yerine geri süzülür. */
export function useShiftDrag(onDrop: (shift: ShiftDto, to: DropTarget, copy: boolean) => boolean) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const drop = useRef(onDrop);
  const cancel = useRef<(() => void) | null>(null);
  const active = useRef(false);
  const session = useRef(0);
  const skipClick = useRef(false);

  useEffect(() => {
    drop.current = onDrop;
  });
  useEffect(() => {
    // Parmakla taşırken sayfa kaymasın. Dinleyici dokunma başlamadan kurulu olmalı.
    const grid = gridRef.current;
    const hold = (e: TouchEvent) => {
      if (active.current && e.cancelable) e.preventDefault();
    };
    grid?.addEventListener("touchmove", hold, { passive: false });
    return () => {
      grid?.removeEventListener("touchmove", hold);
      cancel.current?.();
    };
  }, []);

  function start(e: ReactPointerEvent<HTMLElement>, shift: ShiftDto) {
    if (e.button !== 0 || cancel.current) return;
    const el = e.currentTarget;
    const { pointerId } = e;
    const touch = e.pointerType === "touch";
    const box = el.getBoundingClientRect();
    const from = { x: e.clientX, y: e.clientY };
    const grab = { x: from.x - box.left, y: from.y - box.top };
    const scroller = gridRef.current?.querySelector<HTMLElement>("[data-grid-scroll]");
    const listeners = new AbortController();
    const token = ++session.current;
    let at = from;
    let copy = e.altKey;
    let over: DropTarget | null = null;
    let frame = 0;
    let hold = 0;

    const tick = () => {
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.style.transform = `translate3d(${at.x - grab.x}px, ${at.y - grab.y}px, 0)`;
        overlay.toggleAttribute("data-end", at.x - grab.x + LABEL > window.innerWidth); // etiket sağdan taşmasın
      }
      window.scrollBy(0, edgeSpeed(at.y, 0, window.innerHeight));
      if (scroller) {
        const { left, right } = scroller.getBoundingClientRect();
        scroller.scrollLeft += edgeSpeed(at.x, left, right);
      }
      const next = targetAt(at.x, at.y);
      if (!same(next, over)) {
        over = next;
        setDrag((d) => d && { ...d, over: next });
      }
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      active.current = true;
      skipClick.current = true;
      if (el.isConnected) el.setPointerCapture(pointerId);
      setDrag({ shift, width: box.width, copy, over: null });
      frame = requestAnimationFrame(tick);
    };
    const setCopy = (value: boolean) => {
      if (copy === value) return;
      copy = value;
      setDrag((d) => d && { ...d, copy: value });
    };
    const end = async (commit: boolean) => {
      listeners.abort();
      window.clearTimeout(hold);
      cancelAnimationFrame(frame);
      cancel.current = null;
      if (!active.current) return;
      active.current = false;
      setTimeout(() => (skipClick.current = false)); // bırakmanın ardından gelen tıklama düzenlemeyi açmasın
      const overlay = overlayRef.current;
      const accepted = commit && over !== null && drop.current(shift, over, copy);
      if (!accepted && overlay && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const home = (el.isConnected ? el : overlay).getBoundingClientRect();
        await overlay
          .animate([{ transform: overlay.style.transform }, { transform: `translate3d(${home.left}px, ${home.top}px, 0)` }], {
            duration: 180,
            easing: "cubic-bezier(0.23, 1, 0.32, 1)",
            fill: "forwards",
          })
          .finished.catch(() => undefined);
      }
      if (session.current === token) setDrag(null);
    };

    cancel.current = () => void end(false);
    const on = <K extends keyof WindowEventMap>(type: K, run: (ev: WindowEventMap[K]) => void) =>
      window.addEventListener(type, run, { signal: listeners.signal });
    on("pointermove", (ev) => {
      if (ev.pointerId !== pointerId) return;
      at = { x: ev.clientX, y: ev.clientY };
      if (active.current) return setCopy(ev.altKey);
      if (Math.hypot(at.x - from.x, at.y - from.y) < (touch ? TOUCH_SLOP : MOUSE_SLOP)) return;
      if (touch) void end(false); // basılı tutmadan kaydırdı: sayfa kaysın
      else begin();
    });
    on("pointerup", (ev) => ev.pointerId === pointerId && void end(true));
    on("pointercancel", (ev) => ev.pointerId === pointerId && void end(false));
    on("blur", () => void end(false));
    on("keydown", (ev) => {
      if (ev.key === "Escape") void end(false);
      if (ev.key === "Alt") setCopy(true);
    });
    on("keyup", (ev) => ev.key === "Alt" && setCopy(false));
    if (touch) hold = window.setTimeout(begin, HOLD_MS);
  }

  /** Taşınabilir kartın düğmesine verilir; onOpen yalnız gerçek tıklamada çalışır. */
  const handle = (shift: ShiftDto, onOpen: () => void) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => start(e, shift),
    onClick: () => {
      if (!skipClick.current) onOpen();
    },
    // Tablette basılı tutunca tarayıcının menüsü açılmasın.
    onContextMenu: (e: MouseEvent) => {
      if ((e.nativeEvent as PointerEvent).pointerType === "touch") e.preventDefault();
    },
  });

  return { drag, gridRef, overlayRef, handle };
}
