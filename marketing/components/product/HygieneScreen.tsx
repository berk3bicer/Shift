import clsx from "clsx";
import { Printer } from "lucide-react";
import { Card, GhostBtn, PageHead } from "./parts";

// web/components/hygiene/LogbookBoard minyatürü. Örnek veri; sınırlar işletmenin yazdığı değerlerdir.
type Reading = { v: string; at: string; out?: boolean };
const DAYS: { day: string; who: string; cells: Reading[][] }[] = [
  { day: "9 Ara Çar", who: "Elif Şahin", cells: [[{ v: "3,4", at: "07:12" }], [{ v: "4,1", at: "07:13" }], [{ v: "-19", at: "07:14" }]] },
  { day: "10 Ara Per", who: "Emre Doğan", cells: [[{ v: "9", at: "07:08", out: true }, { v: "4,2", at: "07:40" }], [{ v: "3,8", at: "07:09" }], [{ v: "-20", at: "07:10" }]] },
  { day: "11 Ara Cum", who: "Deniz Koç", cells: [[{ v: "3,1", at: "07:15" }], [{ v: "4,4", at: "07:16" }], [{ v: "-19", at: "07:17" }]] },
];
const COLUMNS = [["Soğuk dolap (°C)", "0 ile 5 arası"], ["Vitrin dolabı (°C)", "0 ile 6 arası"], ["Dondurucu (°C)", "en çok -18"]];

export default function HygieneScreen() {
  return (
    <div>
      <PageHead title="Hijyen Defteri" sub="Aralık 2026">
        <GhostBtn><Printer className="size-3" /> Yazdır</GhostBtn>
      </PageHead>
      <Card className="overflow-hidden">
        <p className="border-b border-line px-3 py-2.5 text-[12px] font-semibold text-[#1c1713]">Sabah sıcaklık kaydı</p>
        <table className="w-full text-left text-[10px] sm:text-[12px]">
          <thead className="border-b border-line bg-[#f5f2ee] text-muted">
            <tr>
              <th className="px-2 py-2 font-medium sm:px-3">Gün</th>
              {COLUMNS.map(([name, limit]) => (
                <th key={name} className="px-2 py-2 font-medium sm:px-3">
                  {name}
                  <span className="block font-normal">{limit}</span>
                </th>
              ))}
              <th className="hidden px-3 py-2 font-medium sm:table-cell">Kim</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {DAYS.map((d) => (
              <tr key={d.day}>
                <td className="px-2 py-2.5 text-[#1c1713] sm:px-3">{d.day}</td>
                {d.cells.map((readings, i) => (
                  <td key={i} className="px-2 py-2.5 sm:px-3">
                    {readings.map((r) => (
                      <span key={r.at} className="block">
                        <span className={clsx("font-semibold", r.out ? "text-[#a12e23]" : "text-[#1c1713]")}>{r.v}</span>{" "}
                        <span className="text-muted">{r.at}{r.out && ", sınır dışı"}</span>
                      </span>
                    ))}
                  </td>
                ))}
                <td className="hidden px-3 py-2.5 text-muted sm:table-cell">{d.who}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="mt-3 px-3 py-2.5">
        <p className="text-[12px] font-semibold text-[#1c1713]">Sınır dışı ölçümler</p>
        <p className="mt-1 text-[12px] text-[#1c1713]">10 Ara, Soğuk dolap, 9 °C</p>
        <p className="text-[12px] text-muted">Kapı aralıktı, kapattım. Emre Doğan, 07:08</p>
      </Card>
    </div>
  );
}
