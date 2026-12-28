import Link from "next/link";
import { ButtonLink } from "@/components/ui";
import { cn } from "@/lib/cn";

const VIEWS = [
  { href: "/today/shifts", label: "Benim" },
  { href: "/today/shifts/team", label: "Ekip" },
] as const;

/** "Vardiyalar" sekmesinin başı: kendi vardiyaların ve ekibin çizelgesi arasında geçiş.
 *  İki sayfada da aynı yerde durur, geçerken hiçbir şey kaymaz. */
export default function ShiftsHeader({ view }: { view: (typeof VIEWS)[number]["href"] }) {
  return (
    <header className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="text-title text-ink">Vardiyalar</h1>
        <div className="flex gap-2">
          <ButtonLink href="/today/trades" variant="secondary" size="sm">Takas</ButtonLink>
          <ButtonLink href="/today/pool" variant="secondary" size="sm" aria-label="Vardiya havuzu">Havuz</ButtonLink>
        </div>
      </div>
      <nav aria-label="Kimin vardiyaları" className="mt-3 grid grid-cols-2 panel:max-w-xs gap-0.5 rounded-lg bg-ink/[0.05] p-0.5">
        {VIEWS.map((v) => (
          <Link
            key={v.href}
            href={v.href}
            aria-current={v.href === view ? "page" : undefined}
            className={cn(
              "flex h-10 items-center justify-center rounded-md text-[13px] font-medium transition-colors",
              v.href === view ? "bg-surface text-ink shadow-xs ring-1 ring-ink/5" : "text-muted hover:text-ink",
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
