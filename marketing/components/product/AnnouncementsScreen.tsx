import { Card, PageHead, Pill, PrimaryBtn } from "./parts";

const ITEMS = [
  { t: "Cumartesi kampanya günü", b: "Tüm filtre kahvelerde ikinci bardak yarı fiyat. Vitrin düzeni Cuma kapanışında hazırlanacak.", when: "Bugün 09:10", tone: "accent" as const, tag: "Yeni" },
  { t: "Yeni hafta çizelgesi yayında", b: "7–13 Aralık programı yayınlandı. Değişiklik talepleri havuzdan yapılır.", when: "Pzt 07:45", tone: "ok" as const, tag: "Yayında" },
  { t: "Hijyen denetimi Salı günü", b: "Mutfak ve tezgah alanları Salı sabahı kontrol edilecek.", when: "Çar 18:20", tone: "neutral" as const, tag: "Tüm ekip" },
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
              <p className="text-[13px] font-semibold text-[#1c1713]">{a.t}</p>
              <Pill tone={a.tone}>{a.tag}</Pill>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-[#3a322b]">{a.b}</p>
            <p className="mt-1.5 flex justify-between text-[11px] text-muted">
              <span>Zeynep Ateş</span>
              <span className="tabular-nums">{a.when}</span>
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
