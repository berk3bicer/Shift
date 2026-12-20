import { Card, PageHead, Pill, PrimaryBtn } from "./parts";

const NOTES = [
  { who: "Emre Doğan", when: "Per 10, 15:30", tag: "Stok", tone: "warn" as const, t: "Badem sütü bitti, yarın sabah siparişe eklenmeli. Vitrin dolabı 14:00'te silindi." },
  { who: "Hakan Yıldız", when: "Per 10, 23:05", tag: "Ekipman", tone: "danger" as const, t: "Öğütücü ince ayarda takılıyor; sabah vardiyası ilk shot'ı kontrol etsin." },
  { who: "Selin Arslan", when: "Çar 9, 20:10", tag: "Genel", tone: "neutral" as const, t: "Cuma 14:00'e 8 kişilik rezervasyon var, teras masaları hazır olsun." },
];

export default function NotesScreen() {
  return (
    <div>
      <PageHead title="Vardiya Defteri" sub="Vardiyalar arası devir notları">
        <PrimaryBtn>Not ekle</PrimaryBtn>
      </PageHead>
      <div className="space-y-1.5">
        {NOTES.map((n) => (
          <Card key={n.when} className="p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#1c1713]">{n.who}</p>
              <span className="flex items-center gap-1.5">
                <Pill tone={n.tone}>{n.tag}</Pill>
                <span className="text-[10px] tabular-nums text-muted">{n.when}</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#3a322b]">{n.t}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
