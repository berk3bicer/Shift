"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search, User } from "lucide-react";
import { Button, IconButton, Input, Modal, ModalBody } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fetchStaffList } from "@/lib/api-client";
import { Permission } from "@/lib/permissions";
import { can, type Access } from "@/lib/roles";
import { showSpot } from "@/lib/spot";
import type { StaffExtras } from "./nav";
import { usePilot } from "./PilotContext";
import { personPlaces, placesFor, search, type Hit } from "./search";

const OPEN = "shiftle:ara";

/** Telefonda aramanın düğmesi: yöneticide "Menü"nün başında, personelde üst şeritte (yalnız simge).
 *  Pencereyi kenar menüdeki CommandMenu açar. */
export function SearchButton({ iconOnly, onPress }: { iconOnly?: boolean; onPress?: () => void }) {
  if (iconOnly) {
    return (
      <IconButton type="button" variant="ghost" label="Ara" className="panel:hidden!" onClick={() => window.dispatchEvent(new Event(OPEN))}>
        <Search />
      </IconButton>
    );
  }
  return (
    <Button type="button" variant="secondary" fullWidth leftIcon={<Search />} onClick={() => { onPress?.(); window.dispatchEvent(new Event(OPEN)); }}>
      Sayfa, iş ya da ayar ara
    </Button>
  );
}

// Arama: Cmd/Ctrl+K, kenar menüdeki düğme ya da telefondaki Menü. Sayfaları ve içlerindeki işleri bulur
// (search.ts); seçince o sayfaya gider ve aranan yeri gösterir (lib/spot).

export function CommandMenu({ me, staff }: { me: Access; staff?: StaffExtras }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const pilot = usePilot();
  // Kişiler pencere ilk açılınca bir kez istenir; alınamazsa arama sayfalarla çalışmayı sürdürür.
  const [people, setPeople] = useState<{ id: string; fullName: string }[]>([]);
  const seesTeam = !staff && can(me, Permission.Team);
  useEffect(() => {
    if (!open || !seesTeam) return;
    let stale = false;
    fetchStaffList()
      .then((list) => { if (!stale) setPeople(list.filter((p) => !p.erasedAt)); })
      .catch(() => undefined);
    return () => { stale = true; };
  }, [open, seesTeam]);
  const found = open ? search([...placesFor(me, pilot, staff), ...personPlaces(people, User)], query) : [];

  useEffect(() => {
    const show = () => {
      setQuery("");
      setIndex(0);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN, show);
    };
  }, []);

  // Ok tuşuyla listenin dışına taşan seçim görünür kalsın.
  useEffect(() => {
    if (open) document.getElementById(`command-${index}`)?.scrollIntoView({ block: "nearest" });
  }, [open, index]);

  function go(hit: Hit) {
    setOpen(false);
    router.push(hit.href);
    showSpot(hit);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN))}
        aria-label="Ara"
        title="Ara"
        className="mt-2 flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 text-sm text-muted transition-colors hover:border-line-strong hover:text-ink touch:h-10 rail:justify-center rail:px-0"
      >
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="rail:hidden">Ara</span>
        <kbd className="ml-auto rail:hidden touch:hidden rounded-md border border-line px-1.5 font-sans text-xs">⌘K</kbd>
      </button>
      {/* Kenar menü telefonda gizlidir, pencere içinde kalırsa görünmez. */}
      {open && createPortal(
        <Modal title="Ne arıyorsun?" onClose={() => setOpen(false)}>
          <ModalBody>
            <Input
              data-autofocus
              aria-label="Sayfa, iş ya da ayar ara"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-list"
              aria-activedescendant={found[index] ? `command-${index}` : undefined}
              placeholder={staff ? "Örneğin: mola, takas, kalan izin" : seesTeam ? "Örneğin: mola, şablon ya da bir ad" : "Örneğin: mola, şablon, kişi ekle"}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, found.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && found[index]) {
                  e.preventDefault();
                  go(found[index]);
                }
              }}
            />
            {/* Yükseklik sabit: yazdıkça pencere büyüyüp küçülmez, yazı kutusu yerinde durur. */}
            <div className="sm:h-[26rem] sm:overflow-y-auto sm:overscroll-contain">
            {found.length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted">Bunu bulamadım. Daha kısa ya da başka bir sözle dene.</p>
            ) : (
              <ul id="command-list" role="listbox" aria-label="Sonuçlar" className="space-y-0.5">
                {found.map((item, i) => (
                  <li key={`${item.href} ${item.label}`} role="presentation">
                    <button
                      type="button"
                      role="option"
                      id={`command-${i}`}
                      tabIndex={-1}
                      aria-selected={i === index}
                      onClick={() => go(item)}
                      onMouseEnter={() => setIndex(i)}
                      className={cn("flex min-h-10 w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink", i === index && "bg-subtle")}
                    >
                      <item.icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={cn(item.hint && "font-medium")}>{item.label}</span>
                          {item.page && item.page !== item.label && <span className="shrink-0 text-xs text-muted">{item.page}</span>}
                        </span>
                        {item.hint && <span className="mt-0.5 block text-[13px] leading-[18px] text-muted">{item.hint}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            </div>
          </ModalBody>
        </Modal>,
        document.body,
      )}
    </>
  );
}
