"use client";

import { createContext, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { PanelLeft } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { MENU_COOKIE, type MenuState } from "@/lib/menu-cookie";

// Yönetici ve personel kabuğu. Menü içeriğin ÜSTÜNE açılmaz: yer açar, içerik daralır (--side, globals.css).
// Bir kez açılınca açık kalır; başka yere tıklamak ya da sayfa değiştirmek kapatmaz.
// "auto" = hiç dokunulmamış: geniş ekranda açık, tablette dar şerit.
const WIDE = "(min-width: 64rem)";
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

// Personelde yan çevrilmiş telefon da alt çubuklu kalır (panel:, globals.css).
const SIDE = {
  manager:
    "print:hidden sm:fixed sm:inset-y-0 sm:left-0 sm:z-40 sm:flex sm:w-(--side) sm:flex-col sm:border-r sm:border-line sm:bg-sidebar sm:pl-[env(safe-area-inset-left)] sm:pt-[env(safe-area-inset-top)]",
  staff:
    "print:hidden! panel:fixed panel:inset-y-0 panel:left-0 panel:z-40 panel:flex panel:w-(--side) panel:flex-col panel:border-r panel:border-line panel:bg-sidebar panel:pl-[env(safe-area-inset-left)] panel:pt-[env(safe-area-inset-top)]",
};

const watchWide = (notify: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", notify);
  return () => mq.removeEventListener("change", notify);
};

const MenuContext = createContext<{ open: boolean; toggle: () => void }>({ open: true, toggle: () => {} });

export function Shell({ initialMenu, side, bar, staff = false, children }: { initialMenu: MenuState; staff?: boolean; side: ReactNode; bar: ReactNode; children: ReactNode }) {
  const [menu, setMenu] = useState(initialMenu);
  const isWide = useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches, () => true);
  const open = menu === "auto" ? isWide : menu === "open";
  const sideRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Yerleşim bir kerede değişir; göze görünen kayma yalnız transform. Yarıda tekrar basılırsa
  // olduğu yerden döner.
  function toggle() {
    const next: MenuState = open ? "closed" : "open";
    document.cookie = `${MENU_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    const content = contentRef.current;
    if (!content) return setMenu(next);
    const style = getComputedStyle(content);
    const before = parseFloat(style.paddingLeft) + new DOMMatrix(style.transform).m41;
    content.getAnimations().forEach((a) => a.cancel());
    flushSync(() => setMenu(next));
    const shift = before - parseFloat(getComputedStyle(content).paddingLeft);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: next === "open" ? 220 : 180, easing: EASE };
    content.animate([{ transform: `translateX(${shift}px)` }, { transform: "translateX(0)" }], timing);
    if (shift < 0) sideRef.current?.animate([{ clipPath: `inset(0 ${-shift}px 0 0)` }, { clipPath: "inset(0)" }], timing);
  }

  return (
    <MenuContext value={{ open, toggle }}>
      <div data-menu={menu} data-staff={staff || undefined} className="ui-shell min-h-dvh overflow-x-clip bg-canvas">
        {/* Telefonda yalnız üst şerit (kendisi sabit), 640px'ten sonra soldaki menü. */}
        <div
          ref={sideRef}
          className={staff ? SIDE.staff : SIDE.manager}
        >
          {side}
        </div>
        <div
          ref={contentRef}
          className="pb-(--bar) pl-[max(var(--side),env(safe-area-inset-left))] pr-[env(safe-area-inset-right)] pt-(--shell-top) print:p-0"
        >
          {children}
        </div>
        {bar}
      </div>
    </MenuContext>
  );
}

export function MenuToggle() {
  const { open, toggle } = useContext(MenuContext);
  return (
    <IconButton label={open ? "Menüyü daralt" : "Menüyü aç"} type="button" onClick={toggle} aria-expanded={open} aria-controls="yan-menu" className="max-sm:hidden! [@media(max-height:500px)_and_(pointer:coarse)]:in-data-staff:hidden!">
      <PanelLeft />
    </IconButton>
  );
}

/** Menü dar şeritken simgelerin adı ipucunda yazar. */
export const useMenuOpen = () => useContext(MenuContext).open;
