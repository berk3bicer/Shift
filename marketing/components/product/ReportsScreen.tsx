import { Card, PEOPLE, PageHead, POSITIONS, at, toneStyle } from "./parts";

// web/components/reports/HoursReportBoard minyatürü. Fazla mesai iki grafikte de aynı koyu renk. Örnek veri.
const WEEKS: [string, number, number][] = [["2–8", 262, 0], ["9–15", 271, 6], ["16–22", 268, 9], ["23–30", 284, 8]];
export const PEOPLE_HOURS: Record<string, [number, number]> = {
  "Elif Şahin": [184, 12], "Emre Doğan": [166, 2], "Ece Demirtaş": [142, 0], "Selin Arslan": [160, 0],
  "Mert Aydın": [172, 4], "Deniz Koç": [185, 5], "Hakan Yıldız": [152, 0], "Zeynep Ateş": [147, 0],
};
const MAX_WEEK = 300;
const MAX = 200;
const total = Object.values(PEOPLE_HOURS).reduce((t, [h]) => t + h, 0);
const over = Object.values(PEOPLE_HOURS).reduce((t, [, o]) => t + o, 0);

export default function ReportsScreen() {
  return (
    <div className="@container">
      <PageHead title="Raporlar" sub="Kasım 2026, puantaj kayıtlarından" />
      <div className="grid items-start gap-2.5 @min-[34rem]:grid-cols-[13rem_minmax(0,1fr)]">
        <Card className="p-3">
          <p className="text-[11px] text-muted">Toplam</p>
          <p className="text-[20px] font-semibold tabular-nums leading-tight text-[#1c1713]">{total} sa</p>
          <p className="text-[11px] text-muted">{over} sa fazla mesai</p>
          <div className="mt-4 flex h-32 items-end gap-3 border-b border-[#d6cec3]">
            {WEEKS.map(([label, h, o], k) => (
              <span key={label} className="flex h-full flex-1 flex-col items-center justify-end">
                <span className="mb-1 text-[11px] font-medium tabular-nums text-[#1c1713]">{h}</span>
                <span className="act act-grow-y flex w-6 flex-col" style={{ height: `${(h / MAX_WEEK) * 82}%`, ...at(200 + k * 120) }}>
                  {o > 0 && <span className="mb-0.5 block shrink-0 rounded-t bg-[#2e1e16]" style={{ height: `${Math.max(5, (o / h) * 100)}%` }} />}
                  <span className={`block flex-1 bg-[#a47864] ${o > 0 ? "" : "rounded-t"}`} />
                </span>
              </span>
            ))}
          </div>
          <div className="mt-1.5 flex gap-3">
            {WEEKS.map(([label]) => <span key={label} className="flex-1 whitespace-nowrap text-center text-[10px] tabular-nums text-muted">{label}</span>)}
          </div>
          <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-2.5 text-[11px] text-muted"><span className="size-2.5 rounded-[3px] bg-[#2e1e16]" /> Fazla mesai</p>
        </Card>
        <Card className="overflow-hidden">
          {POSITIONS.map((pos, pi) => (
            <div key={pos} style={toneStyle(pos)}>
              <p className="bg-tone-soft px-3 py-1 text-[11px] font-semibold text-tone-ink">{pos}</p>
              <ul className="py-1">
                {Object.keys(PEOPLE).filter((n) => PEOPLE[n] === pos).map((n, k) => {
                  const [h, o] = PEOPLE_HOURS[n];
                  return (
                    <li key={n} className="flex items-center gap-3 px-3 py-1.5 text-[11px]">
                      <span className="w-20 shrink-0 font-medium leading-tight text-[#1c1713]">{n}</span>
                      <span className="flex h-3.5 flex-1">
                        <span className="act act-grow-x flex h-full gap-0.5" style={{ width: `${(h / MAX) * 100}%`, ...at(250 + pi * 110 + k * 60) }}>
                          <span className={`h-full flex-1 bg-tone ${o ? "" : "rounded-r"}`} />
                          {o > 0 && <span className="h-full rounded-r bg-[#2e1e16]" style={{ width: `${(o / h) * 100}%` }} />}
                        </span>
                      </span>
                      <span className="w-11 shrink-0 text-right font-medium tabular-nums text-[#1c1713]">{h} sa</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
