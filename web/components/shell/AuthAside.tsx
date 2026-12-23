import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { isLightTone } from "@/lib/position-color";

// Giriş ekranlarının sağ yarısı: ekibin bir haftası, panelin çizelgesiyle aynı dilde.
// Süs olduğu için ekran okuyucudan gizli, tıklanmaz ve hareket etmez. Adlar örnektir.
const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum"];
const ROWS: { name: string; tone: string; shifts: (string | null)[] }[] = [
  { name: "Elif", tone: "#0f4c81", shifts: ["07:00–15:00", null, "07:00–15:00", "07:00–15:00", "12:00–20:00"] },
  { name: "Emre", tone: "#0f4c81", shifts: [null, "07:00–15:00", null, "12:00–20:00", "07:00–15:00"] },
  { name: "Ece", tone: "#9b2335", shifts: ["10:00–18:00", "10:00–18:00", null, "10:00–18:00", "12:00–20:00"] },
  { name: "Selin", tone: "#378661", shifts: [null, "12:00–20:00", "16:00–23:00", null, "12:00–20:00"] },
  { name: "Mert", tone: "#378661", shifts: ["11:00–19:00", null, "11:00–19:00", "16:00–23:00", null] },
  { name: "Hakan", tone: "#d69c2f", shifts: ["16:00–23:00", "16:00–23:00", null, "07:00–15:00", "16:00–23:00"] },
];

export function AuthAside() {
  return (
    <div aria-hidden="true" className="hidden p-3 pl-0 lg:block">
      <div className="sticky top-3 flex h-[calc(100dvh-1.5rem)] flex-col justify-between overflow-hidden rounded-2xl bg-primary pt-12 xl:pt-14">
        <p className="max-w-[17ch] px-12 text-[clamp(1.75rem,2.6vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-on-primary xl:px-14">
          Kim, hangi gün, kaçta. Hepsi tek ekranda.
        </p>
        {/* Sağdan taşar: çizelgenin devamı varmış gibi durur. */}
        <div className="ml-12 mt-10 min-w-[40rem] rounded-tl-2xl bg-surface pb-6 pl-5 pt-4 xl:ml-14">
          <div className="grid grid-cols-[4.5rem_repeat(5,minmax(0,1fr))] gap-x-1.5 text-[13px]">
            <span />
            {DAYS.map((d) => (
              <span key={d} className="border-b border-line pb-3 text-muted">{d}</span>
            ))}
            {ROWS.map((r) => (
              <div key={r.name} className="col-span-full grid grid-cols-subgrid items-center border-b border-line py-2 last:border-b-0">
                <span className="font-medium text-ink">{r.name}</span>
                {r.shifts.map((s, i) =>
                  s ? (
                    <span
                      key={i}
                      style={{ "--tone": r.tone } as CSSProperties}
                      className={cn("flex h-9 items-center rounded-md px-2.5 font-medium tabular-nums", isLightTone(r.tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white")}
                    >
                      {s}
                    </span>
                  ) : (
                    <span key={i} className="h-9" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
