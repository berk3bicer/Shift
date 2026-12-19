"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import clsx from "clsx";
import { LOGIN_URL, REGISTER_URL } from "@/lib/config";
import { MODULE_PAGES } from "@/lib/modules";
import { ButtonLink } from "@/components/ui";
import ShiftleMark from "@/components/ShiftleMark";
import Wordmark from "@/components/Wordmark";

// Nav (TASARIM.md v3): beyaz başlık, kaydırınca alt hairline. Tüm linkler gerçek route.
// Açılır menüler: tıkla ya da üstüne gel; Esc, dışarı tıklama ve odak çıkışı kapatır.
// Hareket yalnız açılıp kapanma: açılır menü tetikleyicisinden büyür (anim-pop), mobil menü
// solarak gelir (anim-fade); reduced-motion'da globals'tan kapalı.
// Konum `fixed` kalır: sayfa kahramanları nav yüksekliği için üst boşluk taşıyor.

const RESOURCES = [
  { href: "/kaynaklar/kafe-rehberi", title: "Kafe operasyon rehberi", desc: "Verilerle ekip yönetimi, kaynaklı sektör verileri" },
];

type PanelKey = "moduller" | "kaynaklar";

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<PanelKey | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  // Olay işleyicileri güncel değeri ref'ten okur (yan etkiler state güncelleyicisine konmaz).
  const panelRef = useRef<PanelKey | null>(null);
  const openRef = useRef(false);
  useEffect(() => {
    panelRef.current = panel;
    openRef.current = open;
  }, [panel, open]);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Route değişince menüleri kapat (render sırasında durum ayarı; effect gerekmez)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
    setPanel(null);
  }

  // Esc kapatır ve odağı tetikleyiciye geri verir; dışarı tıklama kapatır.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const p = panelRef.current;
      if (p) barRef.current?.querySelector<HTMLButtonElement>(`[data-trigger="${p}"]`)?.focus();
      else if (openRef.current) burgerRef.current?.focus();
      setPanel(null);
      setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, []);

  // Mobil menü açıkken sayfa kaymasın
  // Arka içerik inert: Tab menüden dışarı kaçmaz, ekran okuyucu arkayı okumaz.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const others = Array.from(document.body.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !el.contains(headerRef.current),
    );
    others.forEach((el) => (el.inert = open));
    return () => {
      document.body.style.overflow = "";
      others.forEach((el) => (el.inert = false));
    };
  }, [open]);

  // Menü md altında var; ekran genişlerse (tablet döndürme) açık kalıp kaydırmayı kilitlemesin.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Fareyle üzerine gelince açılan menüye hemen ardından gelen tıklama menüyü KAPATMAMALI
  // (hover açar → click toggle kapatırdı). Hover'la açılıştan sonraki 500ms içinde tıklama açık tutar.
  const hoverOpenedAt = useRef(0);
  function openPanel(key: PanelKey) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (panelRef.current !== key) hoverOpenedAt.current = Date.now();
    setPanel(key);
  }
  function togglePanel(key: PanelKey) {
    const justHovered = Date.now() - hoverOpenedAt.current < 500;
    hoverOpenedAt.current = 0;
    setPanel((p) => (p === key && !justHovered ? null : key));
  }
  function scheduleClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPanel(null), 140);
  }

  return (
    <header
      ref={headerRef}
      className={clsx(
        "fixed inset-x-0 top-0 z-50 border-b bg-milk transition-colors",
        scrolled || open ? "border-line" : "border-transparent",
      )}
    >
      <a href="#icerik" className="skip-link">
        İçeriğe atla
      </a>
      <nav className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-6 px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex min-h-11 items-center gap-2" aria-label="Shiftle ana sayfa">
            <ShiftleMark className="h-8 w-8" />
            <Wordmark className="text-xl text-espresso" />
          </Link>

          <div ref={barRef} className="hidden items-center gap-1 md:flex">
            <Dropdown
              id="moduller"
              label="Modüller"
              active={pathname.startsWith("/moduller")}
              open={panel === "moduller"}
              onOpen={() => openPanel("moduller")}
              onLeave={scheduleClose}
              onToggle={() => togglePanel("moduller")}
              onBlurOut={() => setPanel(null)}
              width="w-[26rem]"
            >
              {MODULE_PAGES.map((m) => (
                <MenuItem key={m.slug} href={`/moduller/${m.slug}`} title={m.name} desc={m.short} soon={!!m.phase} />
              ))}
              <MenuItem href="/moduller" title="Tüm modüller" desc="Hepsine tek sayfadan bak" />
            </Dropdown>
            <TopLink href="/neden-shift" label="Neden Shiftle" active={pathname === "/neden-shift"} />
            <TopLink href="/fiyatlar" label="Fiyatlar" active={pathname === "/fiyatlar"} />
            <Dropdown
              id="kaynaklar"
              label="Kaynaklar"
              active={pathname.startsWith("/kaynaklar")}
              open={panel === "kaynaklar"}
              onOpen={() => openPanel("kaynaklar")}
              onLeave={scheduleClose}
              onToggle={() => togglePanel("kaynaklar")}
              onBlurOut={() => setPanel(null)}
              width="w-[22rem]"
            >
              {RESOURCES.map((r) => (
                <MenuItem key={r.href} href={r.href} title={r.title} desc={r.desc} />
              ))}
            </Dropdown>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href={LOGIN_URL}
            className="hidden rounded-md px-2 py-2 text-[0.9375rem] font-medium text-espresso sm:inline-block"
          >
            <span className="link-draw">Giriş yap</span>
          </a>
          <ButtonLink href={REGISTER_URL} variant="primary" size="md">
            Ücretsiz başla
          </ButtonLink>
          <button
            type="button"
            ref={burgerRef}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center rounded-full text-espresso hover:bg-foam md:hidden"
            aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={open}
            aria-controls="mobil-menu"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {open && (
        <div
          id="mobil-menu"
          className="anim-fade fixed inset-x-0 bottom-0 top-16 overflow-y-auto bg-milk md:hidden"
          // Aynı sayfaya giden bağlantıda da kapansın (route değişmezse pathname kapatmaz)
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <div className="mx-auto flex max-w-[1200px] flex-col px-5 pb-10 pt-4">
            <p className="py-2 text-sm font-semibold text-muted">Modüller</p>
            <ul className="border-b border-line pb-3">
              {MODULE_PAGES.map((m) => (
                <li key={m.slug}>
                  <Link href={`/moduller/${m.slug}`} className="flex items-center justify-between py-2.5 text-lg font-medium text-espresso">
                    {m.name}
                    {m.phase && <span className="text-sm font-normal text-muted">Yakında</span>}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/moduller" className="block py-2.5 text-lg font-medium text-espresso">
                  Tüm modüller
                </Link>
              </li>
            </ul>
            <Link href="/neden-shift" className="border-b border-line py-4 text-lg font-medium text-espresso">
              Neden Shiftle
            </Link>
            <Link href="/fiyatlar" className="border-b border-line py-4 text-lg font-medium text-espresso">
              Fiyatlar
            </Link>
            <p className="pt-5 pb-2 text-sm font-semibold text-muted">Kaynaklar</p>
            <ul className="border-b border-line pb-3">
              {RESOURCES.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="block py-2.5 text-lg font-medium text-espresso">
                    {r.title}
                  </Link>
                </li>
              ))}
            </ul>
            <a href={LOGIN_URL} className="py-4 text-lg font-medium text-espresso">
              Giriş yap
            </a>
            <ButtonLink href={REGISTER_URL} variant="primary" size="lg">
              Ücretsiz başla
            </ButtonLink>
          </div>
        </div>
      )}
    </header>
  );
}

function TopLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={clsx(
        "rounded-md px-3 py-2 text-[0.9375rem] font-medium transition-colors hover:text-espresso",
        active ? "text-espresso" : "text-muted",
      )}
    >
      <span className="link-draw">{label}</span>
    </Link>
  );
}

function Dropdown({
  id,
  label,
  active,
  open,
  onOpen,
  onLeave,
  onToggle,
  onBlurOut,
  width,
  children,
}: {
  id: PanelKey;
  label: string;
  active: boolean;
  open: boolean;
  onOpen: () => void;
  onLeave: () => void;
  onToggle: () => void;
  onBlurOut: () => void;
  width: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="relative"
      onMouseEnter={onOpen}
      onMouseLeave={onLeave}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onBlurOut();
      }}
    >
      <button
        type="button"
        data-trigger={id}
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="true"
        className={clsx(
          "inline-flex items-center gap-1 rounded-md px-3 py-2 text-[0.9375rem] font-medium transition-colors hover:text-espresso",
          active || open ? "text-espresso" : "text-muted",
        )}
      >
        {label}
        <ChevronDown size={15} className={clsx("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className={clsx("anim-pop absolute left-0 top-full z-50 pt-2", width)}>
          <div className="rounded-2xl border border-line bg-milk p-2 shadow-frame">{children}</div>
        </div>
      )}
    </div>
  );
}

function MenuItem({ href, title, desc, soon = false }: { href: string; title: string; desc: string; soon?: boolean }) {
  return (
    <Link href={href} className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-foam">
      <span className="flex items-center justify-between gap-3 text-[0.9375rem] font-semibold text-espresso">
        {title}
        {soon && <span className="text-xs font-medium text-muted">Yakında</span>}
      </span>
      <span className="mt-0.5 block text-sm leading-snug text-muted">{desc}</span>
    </Link>
  );
}
