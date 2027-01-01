import clsx from "clsx";
import { DAYS, TODAY } from "@/components/planner";
import { PEOPLE, POSITIONS, GhostBtn, PageHead, PrimaryBtn, ShiftBlock, at, toneStyle } from "@/components/product/parts";

// Panelin çizelge ekranı, alanın kendi pozisyonlarıyla. Saatler paketin açılış ve kapanışından; kişiler ve günler örnektir.
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Gün ikiye, 24 saat açıksa üçe bölünür; vardiya 8 saati geçmez. */
function slots(opens: string, closes: string): [string, string][] {
  const from = minutes(opens);
  const to = minutes(closes) <= from ? minutes(closes) + 24 * 60 : minutes(closes);
  const len = Math.min(8 * 60, to - from);
  if (to - from === 24 * 60) return [0, 1, 2].map((i) => [clock(from + i * len), clock(from + (i + 1) * len)]);
  return [[clock(from), clock(from + len)], [clock(to - len), clock(to)]];
}

const GRID = "grid grid-cols-[minmax(6.75rem,8.5rem)_repeat(7,minmax(0,1fr))]";

export default function SectorWeek({ positions, opens, closes }: { positions: string[]; opens: string; closes: string }) {
  const times = slots(opens, closes);
  const names = Object.keys(PEOPLE);
  const rows = positions.map((pos, r) => ({
    pos,
    tone: POSITIONS[r % POSITIONS.length],
    people: names.map((name, k) => ({ name, k })).filter(({ k }) => k % positions.length === r),
  }));
  // Herkes haftada beş gün; iki izin günü kişiden kişiye kayar. Saat hafta ortasında değişmez: arada dinlenme kalır.
  const works = (k: number, day: number) => (day + k * 2) % 7 > 1;
  const shift = (k: number) => times[(k + Math.floor(k / positions.length)) % times.length];

  return (
    <div className="@container">
      <PageHead title="Çizelge">
        <GhostBtn className="hidden sm:inline-flex">7–13 Ara</GhostBtn>
        <PrimaryBtn>Haftayı yayınla</PrimaryBtn>
      </PageHead>

      <div className="hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)] @min-[44rem]:block">
        <div className={GRID}>
          <span />
          {DAYS.map((d, i) => (
            <span key={d.n} className={clsx("flex items-baseline gap-1 border-l border-line px-2 py-1.5", i === TODAY && "bg-crema-soft")}>
              <span className="text-[13px] font-semibold tabular-nums text-[#1c1713]">{d.n}</span>
              <span className="text-[11px] text-[#3a322b]">{d.short}</span>
            </span>
          ))}
        </div>
        {rows.map(({ pos, tone, people }) => (
          <div key={pos}>
            <p style={toneStyle(tone)} className="border-t border-line bg-tone-soft px-2.5 py-[3px] text-[11px] font-semibold leading-4 text-tone-ink">{pos}</p>
            {people.map(({ name, k }) => (
              <div key={name} className={clsx(GRID, "border-t border-line")}>
                <span className="px-2.5 py-2 text-[11px] font-medium leading-tight text-[#1c1713]">{name}</span>
                {DAYS.map((d, i) => (
                  <span key={d.n} className={clsx("min-h-8 border-l border-line p-[3px]", i === TODAY && "bg-crema-soft/60")}>
                    {works(k, i) && (
                      <span className="act block" style={at(150 + i * 90)}>
                        <ShiftBlock pos={tone} start={shift(k)[0]} end={shift(k)[1]} />
                      </span>
                    )}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Dar çerçeve: seçili günün listesi, paneldeki gibi */}
      <div className="@min-[44rem]:hidden">
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((d, i) => (
            <span key={d.n} className={clsx("rounded-lg py-1.5 text-center text-[11px]", i === TODAY ? "bg-[#2e1e16] text-white" : "text-muted")}>
              {d.short}
              <span className={clsx("block text-[14px] font-semibold tabular-nums", i !== TODAY && "text-[#1c1713]")}>{d.n}</span>
            </span>
          ))}
        </div>
        <div className="mt-2 overflow-hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]">
          {rows.map(({ pos, tone, people }) => {
            const on = people.filter(({ k }) => works(k, TODAY));
            return on.length === 0 ? null : (
              <div key={pos}>
                <p style={toneStyle(tone)} className="bg-tone-soft px-3 py-1 text-[12px] font-semibold text-tone-ink">{pos}</p>
                <div className="space-y-1.5 p-2">
                  {on.map(({ name, k }) => (
                    <span key={name} className="act block" style={at(150 + k * 60)}>
                      <ShiftBlock pos={tone} start={shift(k)[0]} end={shift(k)[1]} title={name} className="px-3! py-2.5! text-[14px]! leading-5!" />
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
