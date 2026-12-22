import { Card, GhostBtn, PageHead, Pill } from "./parts";

// web/components/shiftnotes/ShiftNotesBoard minyatürü. Örnek veri.
const NOTES = [
  { who: "Emre Doğan", when: "15:30", tag: "Biten ürün", tone: "warn" as const, subject: "Badem sütü", t: "Son kutu açıldı, sabaha yetmez.", state: "Görev: Deniz Koç, yarın" },
  { who: "Hakan Yıldız", when: "15:10", tag: "Arıza", tone: "danger" as const, subject: "Öğütücü", t: "İnce ayarda takılıyor, ilk shot'ı kontrol edin.", action: "Giderildi" },
  { who: "Selin Arslan", when: "14:45", t: "Cuma 14.00 için 8 kişilik masa ayrıldı.", state: "Okuyan: Elif Şahin, Mert Aydın" },
];
const SUMMARY = [["Plan", "5 vardiya, 38 sa"], ["Geç gelen", "Mert Aydın 12 dk"], ["Listeler", "2/3 tamamlandı"]];

export default function NotesScreen() {
  return (
    <div>
      <PageHead title="Vardiya Defteri" sub="8 Ocak Cuma" />
      <div className="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
        <Card className="divide-y divide-line">
          {NOTES.map((n) => (
            <div key={n.when} className="p-2.5">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#1c1713]">
                {n.who}
                <span className="text-[10px] font-normal tabular-nums text-muted">{n.when}</span>
                {n.tag && <Pill tone={n.tone}>{n.tag}</Pill>}
              </p>
              {n.subject && <p className="mt-1 text-[11px] font-semibold text-[#1c1713]">{n.subject}</p>}
              <p className="mt-0.5 text-[11px] leading-snug text-[#3a322b]">{n.t}</p>
              {n.state && <p className="mt-1 text-[10px] text-muted">{n.state}</p>}
              {n.action && <div className="mt-1.5"><GhostBtn>{n.action}</GhostBtn></div>}
            </div>
          ))}
        </Card>
        <Card className="overflow-hidden">
          <p className="border-b border-line px-2.5 py-2 text-[11px] font-semibold text-[#1c1713]">Gün özeti</p>
          <dl className="divide-y divide-line text-[10px]">
            {SUMMARY.map(([k, v]) => (
              <div key={k} className="px-2.5 py-1.5">
                <dt className="text-muted">{k}</dt>
                <dd className="tabular-nums text-[#1c1713]">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
}
