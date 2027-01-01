import Link from "next/link";
import clsx from "clsx";
import { hoursLabel, openSpan, type Sector } from "@/lib/sectors";

const HOURS = ["00", "06", "12", "18", "24"];
const COLS = "lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)_17rem] lg:items-center lg:gap-6";

/** Satırların üstündeki saat ölçeği; yalnız geniş ekranda, satırlarla aynı sütunda. */
export function HourScale({ dark = false }: { dark?: boolean }) {
  return (
    <div aria-hidden="true" className={clsx("max-lg:hidden", COLS)}>
      <span />
      <span className={clsx("relative block h-6 text-sm tabular-nums", dark ? "text-foam-ink" : "text-muted")}>
        {HOURS.map((h, i) => (
          <span key={h} className="absolute -translate-x-1/2" style={{ left: `${i * 25}%` }}>{h}</span>
        ))}
      </span>
    </div>
  );
}

/** Bir alan, bir satır: adı, günün hangi saatlerinde açık olduğu, listelerinde ne olduğu. */
export default function SectorRow({ sector, i = 0, dark = false }: { sector: Sector; i?: number; dark?: boolean }) {
  const { left, width } = openSpan(sector);
  return (
    <Link
      href={`/sektorler/${sector.slug}`}
      className={clsx("sector-row group block border-t py-3 lg:py-0", COLS, dark ? "border-espresso-line text-milk [--axis:rgb(255_255_255/0.16)] [--bar-hover:var(--color-milk)]" : "border-line-strong text-espresso [--axis:var(--color-line-strong)] [--bar-hover:var(--color-terra)]")}
    >
      <span className="block font-display text-xl font-bold leading-tight tracking-[-0.02em] lg:text-lg">{sector.name}</span>
      <span className="day-axis relative mt-2 block h-9 lg:mt-0 lg:h-14">
        <span className="absolute inset-y-0.5 lg:inset-y-2.5" style={{ left: `${left}%`, width: `${width}%` }}>
          <span
            className={clsx("grow-x sector-bar absolute inset-0 rounded-md", dark ? "bg-crema" : "bg-espresso")}
            style={{ animationDelay: `${200 + i * 35}ms` }}
          />
          <span className={clsx("relative flex h-full items-center px-2.5 text-sm font-semibold tabular-nums", dark ? "text-espresso" : "text-milk")}>
            {hoursLabel(sector)}
          </span>
        </span>
      </span>
      <span className={clsx("mt-2 block text-sm leading-snug lg:mt-0", dark ? "text-foam-ink" : "text-muted")}>{sector.short}</span>
    </Link>
  );
}
