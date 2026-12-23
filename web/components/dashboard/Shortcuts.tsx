import Link from "next/link";
import { CalendarPlus, GraduationCap, ListPlus, Megaphone, NotebookPen, QrCode } from "lucide-react";
import type { Access } from "@/lib/roles";
import { canOpen } from "@/components/shell/nav";

const ITEMS = [
  { href: "/schedule?yeni=1", icon: CalendarPlus, short: "Vardiya", label: "Vardiya ekle" },
  { href: "/training", icon: GraduationCap, short: "Eğitim", label: "Eğitim" },
  { href: "/tasks?yeni=1", icon: ListPlus, short: "Görev", label: "Görev ekle" },
  { href: "/shift-notes", icon: NotebookPen, short: "Not", label: "Not yaz" },
  { href: "/announcements?yeni=1", icon: Megaphone, short: "Duyuru", label: "Duyuru yaz" },
  { href: "/timeclock?qr=1", icon: QrCode, short: "QR", label: "QR kodunu göster" },
];

// Sık yapılan işler; eğitim kısayolu çizelgeyle uğraşmayana gelir (telefonda yer dar). Telefonda tek sıra simge ve kısa ad, geniş ekranda düğme.
export default function Shortcuts({ access }: { access: Access }) {
  return (
    <nav aria-label="Kısayollar" className="flex gap-2 max-sm:w-full">
      {ITEMS.filter((i) => canOpen(access, i.href) && !(i.href === "/training" && canOpen(access, "/schedule"))).map(({ href, icon: Icon, short, label }) => (
        <Link
          key={href}
          href={href}
          aria-label={label}
          className="flex items-center justify-center rounded-lg border border-line-strong bg-surface font-medium text-ink-soft transition-colors hover:bg-subtle hover:text-ink max-sm:min-w-0 max-sm:flex-1 max-sm:flex-col max-sm:gap-1 max-sm:py-2.5 max-sm:text-xs sm:h-10 desk:h-9 sm:gap-1.5 sm:px-3 sm:text-[13px]"
        >
          <Icon aria-hidden="true" className="size-[18px] shrink-0 text-muted sm:size-4" />
          <span className="sm:hidden">{short}</span>
          <span className="max-sm:hidden">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
