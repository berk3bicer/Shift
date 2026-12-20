import { Card, PageHead, Pill, PrimaryBtn } from "./parts";

const ROWS: { n: string; i: string; o: string; late?: boolean; open?: boolean; h: string }[] = [
  { n: "Elif Şahin", i: "08:02", o: "Devam ediyor", open: true, h: "6s 12dk" },
  { n: "Deniz Koç", i: "07:34", o: "Devam ediyor", open: true, h: "6s 40dk" },
  { n: "Selin Arslan", i: "12:14", o: "Devam ediyor", late: true, open: true, h: "2s 00dk" },
  { n: "Emre Doğan", i: "07:00", o: "15:04", h: "8s 04dk" },
  { n: "Mert Aydın", i: "11:00", o: "19:02", h: "8s 02dk" },
];

export default function TimeclockScreen() {
  return (
    <div>
      <PageHead title="Puantaj" sub="Cuma, 11 Aralık">
        <PrimaryBtn>Giriş / çıkış yap</PrimaryBtn>
      </PageHead>
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[1.4fr_0.7fr_1fr_0.8fr] gap-2 border-b border-line bg-[#f5f2ee] px-3 py-1.5 text-[10px] font-medium text-muted">
          <span>Personel</span><span>Giriş</span><span>Çıkış</span><span className="text-right">Süre</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r) => (
            <li key={r.n} className="grid grid-cols-[1.4fr_0.7fr_1fr_0.8fr] items-center gap-2 px-3 py-2 text-[11px]">
              <span className="truncate font-medium text-[#1c1713]">{r.n}</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {r.i}
              </span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {r.open ? <Pill tone="ok">Çalışıyor</Pill> : r.o}
                {r.late && <Pill tone="warn">Geç giriş</Pill>}
              </span>
              <span className="text-right tabular-nums text-[#3a322b]">{r.h}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
