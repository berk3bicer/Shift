import clsx from "clsx";
import { Ellipsis, Hourglass, Plus, QrCode } from "lucide-react";
import ClockRequest from "./ClockRequest";
import { Avatar, Card, GhostBtn, PageHead, Pill, at } from "./parts";

// web TimeClockBoard minyatürü. En üstteki giriş sahne görününce düşer. Saatin altında kaydın nasıl yapıldığı
// yazar (web lib/clock-source). `requests`: üstte onay bekleyen giriş, altta elle eklenmiş bir kayıt da durur.
const ROWS = [
  { n: "Elif Şahin", d: "11 Ara", i: "08:00", how: "Şube ekranı" },
  { n: "Deniz Koç", d: "11 Ara", i: "06:58", how: "Şube ekranı" },
  { n: "Hakan Yıldız", d: "10 Ara", i: "15:57", o: "23:04", how: "Şube ekranı", h: "7 sa 7 dk" },
  { n: "Mert Aydın", d: "10 Ara", i: "11:12", o: "19:06", how: "Şube ekranı", late: true, h: "7 sa 54 dk" },
  { n: "Ece Demirtaş", d: "10 Ara", i: "09:58", o: "18:03", how: "Şube ekranı", manual: true, h: "8 sa 5 dk" },
];
const GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 @min-[28rem]:grid-cols-[1.4fr_0.6fr_1.1fr_0.8fr_1fr]";
const WIDE = "hidden @min-[28rem]:block";
const NARROW = "@min-[28rem]:hidden";

export default function TimeclockScreen({ requests = false }: { requests?: boolean }) {
  return (
    <div className="@container">
      <PageHead title="Puantaj" sub="Ekibin giriş-çıkış kayıtları">
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><QrCode className="size-3" /> QR kodunu göster</GhostBtn>
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><Plus className="size-3" /> Kayıt ekle</GhostBtn>
        <GhostBtn className="@min-[28rem]:hidden!"><Ellipsis className="size-3.5" /></GhostBtn>
      </PageHead>
      {requests && (
        <Card className="mb-2.5 overflow-hidden">
          <p className="flex items-center gap-2 border-b border-line bg-warn-soft/50 px-3 py-2 text-[12px] font-semibold text-[#1c1713]">
            <Hourglass className="size-3.5 text-warn-ink" /> Onay bekleyenler
          </p>
          <div className="p-3"><ClockRequest /></div>
        </Card>
      )}
      <Card className="overflow-hidden">
        <div className={clsx(GRID, "border-b border-line bg-[#f5f2ee] py-1.5 text-[10px] font-medium text-muted")}>
          <span>Personel</span><span className={WIDE}>Tarih</span><span className={WIDE}>Giriş ve çıkış</span><span className="text-right @min-[28rem]:text-left">Süre</span><span className={WIDE}>Durum</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r, k) => {
            const how = requests && r.manual ? "Elle eklendi" : r.how;
            const hours = `${r.i} – ${r.o ?? "…"}`;
            const state = r.late ? <Pill tone="danger">Geç kaldı</Pill> : r.h ? <span className="text-[11px]">Tamamlandı</span> : <Pill tone="ok">İçeride</Pill>;
            return (
              <li key={r.n} className={clsx(GRID, "py-1.5 text-[11px] leading-snug tabular-nums text-muted", k === 0 && "act act-left bg-crema-soft/60")} style={k === 0 ? at(500) : undefined}>
                <span className="flex items-center gap-2 font-medium text-[#1c1713]">
                  <Avatar name={r.n} className="size-6 shrink-0 text-[9px]" />
                  <span>
                    {r.n}
                    <span className={clsx(NARROW, "block text-[10px] font-normal text-muted")}>{r.d}, {hours}</span>
                    <span className={clsx(NARROW, "block text-[10px] font-normal text-muted")}>{how}</span>
                  </span>
                </span>
                <span className={WIDE}>{r.d}</span>
                <span className={WIDE}><span className="block font-medium text-[#1c1713]">{hours}</span><span className="text-[10px]">{how}</span></span>
                <span className="text-right @min-[28rem]:text-left">
                  {r.h ? <span className="whitespace-nowrap">{r.h}</span> : <span className={WIDE}>–</span>}
                  {(r.late || !r.h) && <span className={clsx(NARROW, "block")}>{state}</span>}
                </span>
                <span className={WIDE}>{state}</span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
