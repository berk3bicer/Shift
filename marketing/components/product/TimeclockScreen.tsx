import clsx from "clsx";
import { LogIn, QrCode } from "lucide-react";
import { Avatar, Card, GhostBtn, PageHead, Pill, PrimaryBtn, at } from "./parts";

// web TimeClockBoard minyatürü. En üstteki giriş sahne görününce düşer.
const ROWS = [
  { n: "Elif Şahin", d: "11 Ara", i: "08:00", how: "QR" },
  { n: "Deniz Koç", d: "11 Ara", i: "06:58", how: "QR" },
  { n: "Hakan Yıldız", d: "10 Ara", i: "15:57", o: "23:04", how: "QR", h: "7 sa 7 dk" },
  { n: "Mert Aydın", d: "10 Ara", i: "11:12", o: "19:06", how: "QR", late: true, h: "7 sa 54 dk" },
  { n: "Ece Demirtaş", d: "10 Ara", i: "09:58", o: "18:03", how: "Telefon", h: "8 sa 5 dk" },
];
// Dar kapta yalnız isim, giriş ve çıkış: isim tek satırda kalır, vardiyadaki kişinin durumu çıkış yerinde yazar.
const GRID = "grid grid-cols-[minmax(0,1fr)_2.5rem_4.75rem] items-center gap-2 px-3 @min-[28rem]:grid-cols-[1.5fr_0.6fr_0.6fr_0.6fr_0.7fr_1fr]";
const WIDE = "hidden @min-[28rem]:block";

export default function TimeclockScreen() {
  return (
    <div className="@container">
      <PageHead title="Puantaj" sub="Ekibin giriş-çıkış kayıtları">
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><QrCode className="size-3" /> QR kodunu göster</GhostBtn>
        <PrimaryBtn className="bg-[#2f6b41]!"><LogIn className="size-3" /> Giriş yap</PrimaryBtn>
      </PageHead>
      <Card className="overflow-hidden">
        <div className={clsx(GRID, "border-b border-line bg-[#f5f2ee] py-1.5 text-[10px] font-medium text-muted")}>
          <span>Personel</span><span className={WIDE}>Tarih</span><span>Giriş</span><span>Çıkış</span><span className={WIDE}>Yöntem</span><span className={WIDE}>Süre</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r, k) => (
            <li key={r.n} className={clsx(GRID, "py-2 text-[11px] tabular-nums text-muted", k === 0 && "act act-left bg-crema-soft/60")} style={k === 0 ? at(500) : undefined}>
              <span className="flex items-center gap-2 font-medium text-[#1c1713]"><Avatar name={r.n} className="size-6 text-[9px] hidden! @min-[22rem]:flex!" /> {r.n}</span>
              <span className={WIDE}>{r.d}</span>
              <span className="font-medium text-[#1c1713]">{r.i}</span>
              <span>{r.o ?? <><span className="@min-[28rem]:hidden"><Pill tone="ok">Vardiyada</Pill></span><span className="hidden @min-[28rem]:inline">–</span></>}</span>
              <span className={WIDE}>{r.how}</span>
              <span className="hidden flex-wrap items-center gap-1 @min-[28rem]:flex">
                {r.h ? <span className="whitespace-nowrap">{r.h}</span> : <Pill tone="ok">Vardiyada</Pill>}
                {r.late && <Pill tone="warn">Geç giriş</Pill>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
