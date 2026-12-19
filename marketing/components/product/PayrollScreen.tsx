import { Card, PageHead, Pill, PrimaryBtn, StatCard } from "./parts";

const ROWS: { n: string; reg: string; ot: string; tot: string; gross: string; st: "Onaylandı" | "Taslak" }[] = [
  { n: "Elif Şahin", reg: "180s", ot: "6s", tot: "186s", gross: "₺28.450", st: "Onaylandı" },
  { n: "Mert Aydın", reg: "176s", ot: "4s", tot: "180s", gross: "₺26.720", st: "Onaylandı" },
  { n: "Deniz Koç", reg: "180s", ot: "9s", tot: "189s", gross: "₺27.980", st: "Taslak" },
  { n: "Selin Arslan", reg: "168s", ot: "0s", tot: "168s", gross: "₺24.300", st: "Taslak" },
  { n: "Emre Doğan", reg: "180s", ot: "2s", tot: "182s", gross: "₺25.640", st: "Taslak" },
];

export default function PayrollScreen() {
  return (
    <div>
      <PageHead title="Bordro" sub="Aralık 2026">
        <PrimaryBtn>Dönemi onayla</PrimaryBtn>
      </PageHead>
      <div className="mb-2.5 grid grid-cols-3 gap-2">
        <StatCard label="Toplam saat" value="905s" hint="5 personel" />
        <StatCard label="Fazla mesai" value="21s" hint="%50 zamlı" />
        <StatCard label="Brüt tutar" value="₺133.090" />
      </div>
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[1.3fr_0.7fr_0.7fr_0.9fr] gap-2 border-b border-line bg-[#f5f2ee] px-3 py-1.5 text-[10px] font-medium text-muted md:grid-cols-[1.3fr_0.6fr_0.7fr_0.6fr_0.9fr_0.9fr]">
          <span>Personel</span>
          <span className="hidden text-right md:block">Normal</span>
          <span className="text-right">Fazla mesai</span>
          <span className="hidden text-right md:block">Toplam</span>
          <span className="text-right">Brüt tutar</span>
          <span className="hidden md:block">Durum</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r) => (
            <li key={r.n} className="grid grid-cols-[1.3fr_0.7fr_0.7fr_0.9fr] items-center gap-2 px-3 py-1.5 text-[11px] tabular-nums md:grid-cols-[1.3fr_0.6fr_0.7fr_0.6fr_0.9fr_0.9fr]">
              <span className="truncate font-medium text-[#1c1713]">{r.n}</span>
              <span className="hidden text-right text-muted md:block">{r.reg}</span>
              <span className="text-right text-muted">{r.ot}</span>
              <span className="hidden text-right text-muted md:block">{r.tot}</span>
              <span className="text-right font-medium text-[#1c1713]">{r.gross}</span>
              <span className="hidden md:block"><Pill tone={r.st === "Onaylandı" ? "ok" : "neutral"}>{r.st}</Pill></span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
