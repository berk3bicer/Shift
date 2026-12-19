import type { CSSProperties } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BandLabel, GhostBtn, PageHead, PrimaryBtn, ShiftChip } from "./parts";

type S = { name?: string; s: string; e: string };
type Day = { short: string; n: number; today?: boolean; bands: [S[], S[], S[]] };

const BANDS = ["Sabah", "Gündüz", "Akşam"] as const;

// 7–13 Aralık; Cuma 11 = bugün. ~27 vardiya, panel bantlarına (SABAH/GÜNDÜZ/AKŞAM) göre dizili.
const DAYS: Day[] = [
  { short: "Pzt", n: 7, bands: [[{ name: "Elif Şahin", s: "07:00", e: "15:00" }, { name: "Deniz Koç", s: "07:30", e: "15:30" }], [{ name: "Mert Aydın", s: "11:00", e: "19:00" }], [{ name: "Hakan Yıldız", s: "16:00", e: "23:00" }]] },
  { short: "Sal", n: 8, bands: [[{ name: "Emre Doğan", s: "07:00", e: "15:00" }, { name: "Deniz Koç", s: "07:30", e: "15:30" }], [{ name: "Selin Arslan", s: "12:00", e: "20:00" }], [{ name: "Mert Aydın", s: "16:00", e: "23:00" }]] },
  { short: "Çar", n: 9, bands: [[{ name: "Elif Şahin", s: "07:00", e: "15:00" }, { name: "Hakan Yıldız", s: "07:30", e: "15:30" }], [{ name: "Zeynep Ateş", s: "10:00", e: "18:00" }], [{ name: "Selin Arslan", s: "16:00", e: "23:00" }]] },
  { short: "Per", n: 10, bands: [[{ name: "Emre Doğan", s: "07:00", e: "15:00" }, { name: "Deniz Koç", s: "07:30", e: "15:30" }], [{ name: "Mert Aydın", s: "11:00", e: "19:00" }], [{ name: "Hakan Yıldız", s: "16:00", e: "23:00" }, { name: "Selin Arslan", s: "16:00", e: "23:00" }]] },
  { short: "Cum", n: 11, today: true, bands: [[{ name: "Elif Şahin", s: "08:00", e: "16:00" }, { name: "Deniz Koç", s: "07:30", e: "15:30" }], [{ name: "Zeynep Ateş", s: "10:00", e: "18:00" }, { name: "Selin Arslan", s: "12:00", e: "20:00" }], [{ name: "Mert Aydın", s: "16:00", e: "23:00" }, { name: "Hakan Yıldız", s: "16:00", e: "23:00" }]] },
  { short: "Cmt", n: 12, bands: [[{ name: "Emre Doğan", s: "08:00", e: "16:00" }, { name: "Elif Şahin", s: "08:00", e: "16:00" }], [{ name: "Selin Arslan", s: "11:00", e: "19:00" }], [{ name: "Hakan Yıldız", s: "16:00", e: "23:00" }, { name: "Mert Aydın", s: "16:00", e: "23:00" }]] },
  { short: "Paz", n: 13, bands: [[{ name: "Elif Şahin", s: "08:00", e: "16:00" }], [{ name: "Zeynep Ateş", s: "10:00", e: "18:00" }], [{ s: "16:00", e: "23:00" }]] },
];

/**
 * Haftalık çizelge minyatürü (web ScheduleBoard).
 * `animate`: vardiya kartları güne güne yerine oturur (yalnız kahraman; CSS .anim-slot, SSR-güvenli).
 * `compact`: mobil varyantı her genişlikte zorlar (3 gün: Per, Cum, Cmt). Varsayılan: md altında 3 gün, üstünde 7.
 */
export default function ScheduleScreen({ animate = false, compact = false }: { animate?: boolean; compact?: boolean }) {
  const grid = compact
    ? "grid-cols-[46px_repeat(3,minmax(0,1fr))]"
    : "grid-cols-[46px_repeat(3,minmax(0,1fr))] md:grid-cols-[52px_repeat(7,minmax(0,1fr))]";
  // Başlık hücreleri flex (gün adı + sayı arası gap), gövde hücreleri block — gizleme sınıfı ikisine ayrı.
  const hideHead = compact ? "hidden" : "hidden md:flex";
  const hide = compact ? "hidden" : "hidden md:block";

  return (
    <div>
      <PageHead title="Çizelge" sub="Bu hafta 31 vardiya">
        <span className="flex items-center gap-1">
          <span className="flex size-6 items-center justify-center rounded-md border border-[#d6cec3] bg-white text-muted">
            <ChevronLeft className="size-3" />
          </span>
          <span className="min-w-[52px] text-center text-[11px] font-medium tabular-nums text-[#1c1713]">7–13 Ara</span>
          <span className="flex size-6 items-center justify-center rounded-md border border-[#d6cec3] bg-white text-muted">
            <ChevronRight className="size-3" />
          </span>
        </span>
        <span className="hidden sm:inline-flex"><GhostBtn>Şablondan kur</GhostBtn></span>
        <PrimaryBtn>Haftayı yayınla</PrimaryBtn>
      </PageHead>

      <div className="overflow-hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]">
        <div className={clsx("grid border-b border-line", grid)}>
          <div />
          {DAYS.map((d, di) => {
            const visible = di >= 3 && di <= 5;
            return (
              <div
                key={d.n}
                className={clsx(
                  "flex items-center gap-1 border-l border-line px-2 py-1.5",
                  d.today && "bg-crema-soft",
                  !visible && hideHead,
                )}
              >
                <span className="text-[10px] text-muted">{d.short}</span>
                <span className="text-[12px] font-semibold tabular-nums text-[#1c1713]">{d.n}</span>
                {d.today && <span className="size-1.5 rounded-full bg-crema" />}
              </div>
            );
          })}
        </div>
        {BANDS.map((band, bi) => (
          <div key={band} className={clsx("grid", grid, bi > 0 && "border-t border-line")}>
            <div className="px-2 py-2">
              <BandLabel>{band}</BandLabel>
            </div>
            {DAYS.map((d, di) => {
              const visible = di >= 3 && di <= 5;
              return (
                <div
                  key={d.n}
                  className={clsx(
                    "min-h-[44px] space-y-1 border-l border-line p-1",
                    d.today && "bg-crema-soft/50",
                    !visible && hide,
                  )}
                >
                  {d.bands[bi].map((s, si) => (
                    <ShiftChip
                      key={`${s.name ?? "acik"}-${si}`}
                      name={s.name}
                      start={s.s}
                      end={s.e}
                      className={animate ? "anim-slot" : undefined}
                      style={animate ? ({ "--d": `${560 + di * 70 + bi * 25 + si * 12}ms` } as CSSProperties) : undefined}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
