"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Menu, X } from "lucide-react";
import clsx from "clsx";
import { LOGIN_URL, REGISTER_URL } from "@/lib/config";
import { MODULE_PAGES } from "@/lib/modules";
import { ButtonLink } from "@/components/ui";
import ModuleIcon from "@/components/ModuleIcon";
import ShiftleMark from "@/components/ShiftleMark";
import Wordmark from "@/components/Wordmark";

// Nav (TASARIM.md v5): yüzen koyu kapsül, altında kaydırma ilerlemesi. Tüm linkler gerçek route.
// Açılır menüler: tıkla ya da üstüne gel; Esc, dışarı tıklama ve odak çıkışı kapatır.
// Hareket yalnız açılıp kapanma: açılır menü tetikleyicisinden büyür (anim-pop), mobil menü
// solarak gelir (anim-fade); reduced-motion'da globals'tan kapalı.
// Konum `fixed`: sayfa açılışları nav yüksekliği (4.5rem) kadar üst boşluk taşır.

const RESOURCES = [
  { href: "/kaynaklar/ekip-rehberi", title: "Ekip yönetimi rehberi", desc: "Çalışma süresi ve izin, resmî kaynaklarıyla" },
  { href: "/kaynaklar/vardiya-cizelgesi", title: "Vardiya çizelgesi", desc: "Ücretsiz Excel dosyası, boş ve doldurulmuş" },
];

type PanelKey = "moduller" | "sektorler" | "kaynaklar";

export type SectorGroup = { name: string; items: { slug: string; name: string; list: string; items: string[] }[] };

// Sektör adları sunucudan gelir (layout): paket dosyası istemciye inmesin.
export default function Nav({ sectorGroups }: { sectorGroups: SectorGroup[] }) {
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
    const mq = window.matchMedia("(min-width: 1024px)");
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
    <header ref={headerRef} className="site-header pointer-events-none fixed inset-x-0 top-0 z-50 px-2 pt-2 sm:px-3">
      <a href="#icerik" className="skip-link pointer-events-auto">
        İçeriğe atla
      </a>
      <nav
        className={clsx(
          "pointer-events-auto relative z-10 mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-2 rounded-full border border-espresso-line bg-night pl-3 pr-1.5 text-milk transition-shadow duration-300 sm:gap-6 sm:pl-5",
          scrolled && !open && "shadow-frame",
        )}
      >
        <div className="flex items-center gap-4 xl:gap-8">
          <Link href="/" className="flex min-h-11 items-center gap-2" aria-label="Shiftle ana sayfa">
            <ShiftleMark className="h-8 w-8" variant="onDark" />
            <Wordmark className="text-xl text-milk" />
          </Link>

          <div ref={barRef} className="hidden items-center lg:flex xl:gap-1">
            <Dropdown
              id="moduller"
              label="Modüller"
              active={pathname.startsWith("/moduller")}
              open={panel === "moduller"}
              onOpen={() => openPanel("moduller")}
              onLeave={scheduleClose}
              onToggle={() => togglePanel("moduller")}
              onBlurOut={() => setPanel(null)}
              width="w-[min(40rem,calc(100vw-13rem))]"
            >
              <div className="grid grid-cols-2 gap-1">
                {MODULE_PAGES.map((m) => (
                  <MenuItem key={m.slug} href={`/moduller/${m.slug}`} title={m.name} desc={m.short} soon={!!m.phase} icon={m.icon} />
                ))}
              </div>
              <Link
                href="/moduller"
                className="mt-1 flex items-center justify-between rounded-xl bg-foam px-3 py-3 text-[0.9375rem] font-semibold text-espresso hover:bg-foam-2"
              >
                Tüm modüller
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </Dropdown>
            <Dropdown
              id="sektorler"
              label="Sektörler"
              active={pathname.startsWith("/sektorler")}
              open={panel === "sektorler"}
              onOpen={() => openPanel("sektorler")}
              onLeave={scheduleClose}
              onToggle={() => togglePanel("sektorler")}
              onBlurOut={() => setPanel(null)}
              width="w-[min(52rem,calc(100vw-17rem))]"
            >
              <SectorMenu groups={sectorGroups} />
            </Dropdown>
            <TopLink href="/neden-shiftle" label="Neden Shiftle" active={pathname === "/neden-shiftle"} />
            <TopLink href="/fiyatlar" label="Fiyat iste" active={pathname === "/fiyatlar"} />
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

        <div className="flex items-center gap-1 sm:gap-3">
          <a
            href={LOGIN_URL}
            className="hidden whitespace-nowrap rounded-full px-2 py-2 text-[0.9375rem] font-medium text-milk sm:inline-block"
          >
            <span className="link-draw">Giriş yap</span>
          </a>
          <ButtonLink href={REGISTER_URL} variant="on-dark" size="md" className="max-[359px]:px-3!">
            Ücretsiz başla
          </ButtonLink>
          <button
            type="button"
            ref={burgerRef}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center rounded-full text-milk hover:bg-espresso-2 lg:hidden"
            aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={open}
            aria-controls="mobil-menu"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <span aria-hidden="true" className="nav-progress" />
      </nav>

      {open && (
        <div
          id="mobil-menu"
          className="menu-sheet pointer-events-auto fixed inset-x-0 top-0 flex h-dvh flex-col bg-night pt-[4.5rem] text-milk lg:hidden"
          // Aynı sayfaya giden bağlantıda da kapansın (route değişmezse pathname kapatmaz)
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <div className="mx-auto w-full max-w-[1200px] flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <ul>
              {[
                { href: "/moduller", label: "Modüller" },
                { href: "/sektorler", label: "Sektörler" },
                { href: "/neden-shiftle", label: "Neden Shiftle" },
                { href: "/fiyatlar", label: "Fiyat iste" },
                { href: "/kaynaklar/ekip-rehberi", label: "Ekip rehberi" },
                { href: "/kaynaklar/vardiya-cizelgesi", label: "Vardiya çizelgesi" },
              ].map((l, i) => (
                <li key={l.href} className="anim-item border-b border-espresso-line" style={{ "--i": i } as CSSProperties}>
                  <Link
                    href={l.href}
                    aria-current={pathname === l.href ? "page" : undefined}
                    className="group flex min-h-14 items-center justify-between py-2.5 font-display text-[clamp(1.5rem,6.8vw,2.25rem)] font-bold leading-tight tracking-[-0.03em] text-milk aria-[current=page]:text-crema"
                  >
                    {l.label}
                    <ArrowRight size={22} aria-hidden="true" className="opacity-40 group-aria-[current=page]:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
            <ul className="mt-4 grid grid-cols-2 gap-2">
              {MODULE_PAGES.map((m, i) => (
                <li key={m.slug} className="anim-item" style={{ "--i": i + 6 } as CSSProperties}>
                  <Link href={`/moduller/${m.slug}`} className="flex h-full min-h-13 items-center gap-2.5 rounded-2xl bg-espresso-2 px-3 py-2 text-[0.9375rem] font-semibold leading-tight text-milk">
                    <ModuleIcon name={m.icon} className="size-5 shrink-0 text-crema" />
                    <span className="min-w-0">
                      {m.name}
                      {m.phase && <span className="block text-xs font-medium text-foam-ink">Planlanıyor</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {/* Hesabı olanın yolu: liste ne kadar uzun olursa olsun başparmağın altında. "Ücretsiz başla" üstteki çubukta;
              geniş telefonda ve tablette "Giriş yap" da orada, bu alan gizlenir. */}
          <div className="border-t border-espresso-line px-5 sm:hidden pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <ButtonLink href={LOGIN_URL} variant="on-dark-secondary" size="lg" className="w-full">
              Giriş yap
            </ButtonLink>
          </div>
        </div>
      )}
    </header>
  );
}

// Solda gruplu alanlar, sağda üzerine gelinen alanın kendi listesinden ilk üç madde.
function SectorMenu({ groups }: { groups: SectorGroup[] }) {
  const all = groups.flatMap((g) => g.items);
  const [slug, setSlug] = useState(all[0]?.slug);
  const current = all.find((s) => s.slug === slug) ?? all[0];
  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1 columns-3 gap-1 p-1">
        {groups.map((g) => (
          <div key={g.name} className="mb-3 break-inside-avoid">
            <p className="px-2 py-1 text-sm font-semibold text-muted">{g.name}</p>
            <ul>
              {g.items.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/sektorler/${s.slug}`}
                    onMouseEnter={() => setSlug(s.slug)}
                    onFocus={() => setSlug(s.slug)}
                    className={clsx("block rounded-lg px-2 py-1.5 text-[0.9375rem] font-medium leading-snug text-espresso transition-colors", s.slug === slug && "bg-foam")}
                  >
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {current && (
        <div className="flex w-52 shrink-0 flex-col rounded-2xl bg-night p-4 text-milk xl:w-60">
          <div key={current.slug} className="anim-swap">
            <p className="text-sm text-foam-ink">{current.name}</p>
            <p className="mt-1 font-display text-lg font-bold leading-tight">{current.list}</p>
            <ul className="mt-3">
              {current.items.map((t) => (
                <li key={t} className="flex gap-2.5 border-t border-espresso-line py-2.5 text-sm leading-snug">
                  <Check size={16} strokeWidth={2.5} aria-hidden="true" className="mt-0.5 shrink-0 text-crema" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <Link href="/sektorler" className="mt-auto flex min-h-11 items-center justify-between gap-2 pt-2 text-[0.9375rem] font-semibold">
            Tüm sektörler
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}

function TopLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={clsx(
        "whitespace-nowrap rounded-full px-2.5 py-2 xl:px-3 text-[0.9375rem] font-medium transition-colors hover:bg-espresso-2 hover:text-milk",
        active ? "bg-espresso-2 text-milk" : "text-foam-ink",
      )}
    >
      {label}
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
          "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-2 xl:px-3 text-[0.9375rem] font-medium transition-colors hover:bg-espresso-2 hover:text-milk",
          active || open ? "bg-espresso-2 text-milk" : "text-foam-ink",
        )}
      >
        {label}
        <ChevronDown size={15} className={clsx("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className={clsx("anim-pop absolute left-0 top-full z-50 pt-4", width)}>
          <div className="menu-panel rounded-3xl border border-line bg-milk p-2 text-espresso shadow-frame">{children}</div>
        </div>
      )}
    </div>
  );
}

function MenuItem({ href, title, desc, soon = false, icon }: { href: string; title: string; desc: string; soon?: boolean; icon?: string }) {
  return (
    <Link href={href} className="group flex gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-foam">
      {icon && (
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-milk text-espresso transition-colors group-hover:border-espresso group-hover:bg-espresso group-hover:text-milk">
          <ModuleIcon name={icon} className="size-[18px]" />
        </span>
      )}
      <span className="min-w-0 flex-1">
      <span className="flex items-center justify-between gap-3 text-[0.9375rem] font-semibold text-espresso">
        {title}
        {soon && <span className="text-xs font-medium text-muted">Planlanıyor</span>}
      </span>
      <span className="mt-0.5 block text-sm leading-snug text-muted">{desc}</span>
      </span>
    </Link>
  );
}
