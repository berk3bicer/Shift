import Link from "next/link";
import { CalendarPlus, ListPlus, Megaphone, NotebookPen, QrCode } from "lucide-react";

const ITEMS = [
  { href: "/schedule?yeni=1", icon: CalendarPlus, short: "Vardiya", label: "Vardiya ekle" },
  { href: "/tasks?yeni=1", icon: ListPlus, short: "Görev", label: "Görev ekle" },
  { href: "/shift-notes", icon: NotebookPen, short: "Not", label: "Not yaz" },
  { href: "/announcements?yeni=1", icon: Megaphone, short: "Duyuru", label: "Duyuru yaz", managerOnly: true },
  { href: "/timeclock?qr=1", icon: QrCode, short: "QR", label: "QR kodunu göster" },
];

// Sık yapılan işler. Telefonda tek sıra simge ve kısa ad, geniş ekranda düğme.
export default function Shortcuts({ manager }: { manager: boolean }) {
  return (
    <nav aria-label="Kısayollar" className="flex gap-2 max-sm:w-full">
      {ITEMS.filter((i) => manager || !i.managerOnly).map(({ href, icon: Icon, short, label }) => (
        <Link
          key={href}
          href={href}
          aria-label={label}
          className="flex items-center justify-center rounded-lg border border-line-strong bg-surface font-medium text-ink-soft transition-colors hover:bg-subtle hover:text-ink max-sm:min-w-0 max-sm:flex-1 max-sm:flex-col max-sm:gap-1 max-sm:py-2.5 max-sm:text-xs sm:h-9 sm:gap-1.5 sm:px-3 sm:text-[13px]"
        >
          <Icon aria-hidden="true" className="size-[18px] shrink-0 text-muted sm:size-4" />
          <span className="sm:hidden">{short}</span>
          <span className="max-sm:hidden">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
