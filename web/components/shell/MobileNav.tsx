"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import type { Access } from "@/lib/roles";
import { SidebarNav } from "./SidebarNav";
import { NavScroll } from "./NavScroll";

// Mobil/tablet menüsü: hamburger + soldan açılan çekmece (native <dialog> — odak tuzağı,
// Esc, arka plan etkisiz). İçerik masaüstü kenar menüyle AYNI (SidebarNav).
export function MobileNav({
  me,
  branchSwitcher,
  userCard,
}: {
  me: Access;
  branchSwitcher: ReactNode;
  userCard: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  // Açıkken hangi sayfada açıldığını tut: sayfa değişince (geri tuşu dahil) çekmece
  // kendiliğinden kapanmış sayılır — effect içinde setState gerekmez.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const setOpen = (value: boolean) => setOpenedOn(value ? pathname : null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.focus(); // Safari dokunuşla açılınca da × düğmesine odak halkası çiziyor
    }
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Çekmece açıkken ekran masaüstü genişliğine çıkarsa (tablet döndürme) kapat:
  // sarmalayıcı lg:hidden olur ama modal dialog açık kalıp sayfayı kilitlerdi.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setOpenedOn(null);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open]);

  return (
    <div className="lg:hidden">
      <IconButton label="Menüyü aç" type="button" onClick={() => setOpen(true)} aria-expanded={open} className="size-10!">
        <Menu />
      </IconButton>
      <dialog
        ref={ref}
        aria-label="Menü"
        tabIndex={-1}
        className="ui-drawer outline-none!"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        {/* Alçak ekranda (yan çevrilmiş telefon) menü değil çekmecenin bütünü kayar, yoksa listeye bir satır kalıyor. */}
        <div className="flex h-full flex-col pl-[env(safe-area-inset-left)] [@media(max-height:30rem)]:overflow-y-auto">
          <div className="flex h-(--shell-top) shrink-0 items-center justify-between border-b border-line pl-4 pr-2 pt-[env(safe-area-inset-top)]">
            <span className="flex items-center gap-2">
              <ShiftleMark className="size-7" />
              <Wordmark className="text-[19px] text-ink" />
            </span>
            <IconButton label="Menüyü kapat" type="button" onClick={() => setOpen(false)}>
              <X />
            </IconButton>
          </div>
          <div className="shrink-0 px-3 pt-3">{branchSwitcher}</div>
          <NavScroll className="px-3 pb-3 pt-5 [@media(max-height:30rem)]:flex-none! [@media(max-height:30rem)]:overflow-visible!">
            <SidebarNav me={me} onNavigate={() => setOpen(false)} />
          </NavScroll>
          <div className="shrink-0 border-t border-line p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {userCard}
          </div>
        </div>
      </dialog>
    </div>
  );
}
