import { Card, PageHead, Pill, PrimaryBtn, at } from "./parts";

const ITEMS = [
  { t: "Kampanya yarın başlıyor", b: "Seçili ürünlerde ikincisi yarı fiyat. Vitrin bu akşam hazırlanacak.", when: "Bugün 09:10", tone: "accent" as const, tag: "Yarın çalışanlar", read: "5 kişiden 4 kişi okudu" },
  { t: "Teslimat 14:00'e kaydı", b: "Depo kapısını o saatte açık tutalım.", when: "Bugün 08:20", tone: "ok" as const, tag: "Bugün çalışanlar", read: "Herkes okudu" },
  { t: "Yeni hafta çizelgesi yayında", b: "7–13 Aralık programı yayınlandı.", when: "4 Ara 17:45", tone: "neutral" as const, tag: "Tüm şube", read: "Herkes okudu" },
];

// İlk duyurunun okunma dökümü: okumayan en üstte.
const UNREAD = ["Hakan Yıldız"];
const READ = [["Elif Şahin", "09:12"], ["Ece Demirtaş", "09:31"], ["Emre Doğan", "10:05"], ["Mert Aydın", "10:20"]];

export default function AnnouncementsScreen() {
  return (
    <div>
      <PageHead title="Duyurular" sub="Kime gideceğini sen seçersin">
        <PrimaryBtn>Duyuru yayınla</PrimaryBtn>
      </PageHead>
      <div className="space-y-1.5">
        {ITEMS.map((a, i) => (
          <Card key={a.t} className="p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p className="text-[13px] font-semibold text-[#1c1713]">{a.t}</p>
              <Pill tone={a.tone} className="whitespace-nowrap">{a.tag}</Pill>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-[#3a322b]">{a.b}</p>
            <p className="mt-1.5 flex justify-between text-[11px] text-muted">
              <span>Zeynep Ateş</span>
              <span className="tabular-nums">{a.when}</span>
            </p>
            <p className="mt-1 text-[11px] font-medium text-[#1c1713] underline underline-offset-2">{a.read}</p>
            {i === 0 && (
              <div className="act mt-2 border-t border-line pt-2 text-[11px]" style={at(700)}>
                <p className="font-semibold">Henüz okumadı ({UNREAD.length})</p>
                {UNREAD.map((n) => <p key={n} className="mt-0.5">{n}</p>)}
                <p className="mt-2 font-semibold">Okudu ({READ.length})</p>
                {READ.map(([n, time]) => (
                  <p key={n} className="mt-0.5 flex justify-between gap-2 text-muted">
                    <span>{n}</span>
                    <span className="tabular-nums">{time}</span>
                  </p>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
