import { Card, PageHead, Pill, PrimaryBtn } from "./parts";

const ITEMS = [
  { t: "Cumartesi kampanya günü", b: "Tüm filtre kahvelerde ikinci bardak yarı fiyat. Vitrin düzeni Cuma kapanışında hazırlanacak.", when: "Bugün 09:10", read: "5/7 okudu", tone: "accent" as const, tag: "Yeni" },
  { t: "Yeni hafta çizelgesi yayında", b: "7–13 Aralık programı yayınlandı. Değişiklik talepleri havuzdan yapılır.", when: "Pzt 07:45", read: "7/7 okudu", tone: "ok" as const, tag: "Okundu" },
  { t: "Hijyen denetimi Salı günü", b: "Mutfak ve tezgah alanları Salı sabahı kontrol edilecek.", when: "Çar 18:20", read: "6/7 okudu", tone: "neutral" as const, tag: "Tüm ekip" },
];

export default function AnnouncementsScreen() {
  return (
    <div>
      <PageHead title="Duyurular" sub="Tüm ekibe tek mesaj">
        <PrimaryBtn>Duyuru yayınla</PrimaryBtn>
      </PageHead>
      <div className="space-y-1.5">
        {ITEMS.map((a) => (
          <Card key={a.t} className="p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-[#1c1713]">{a.t}</p>
              <Pill tone={a.tone}>{a.tag}</Pill>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#3a322b]">{a.b}</p>
            <p className="mt-1.5 flex justify-between text-[10px] text-muted">
              <span>Zeynep Ateş</span>
              <span className="tabular-nums">{a.when}, {a.read}</span>
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
