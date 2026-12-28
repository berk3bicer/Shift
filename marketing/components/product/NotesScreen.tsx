import clsx from "clsx";
import { Avatar, Card, GhostBtn, PageHead, Pill, at } from "./parts";

// web/components/shiftnotes/ShiftNotesBoard minyatürü. Örnek veri; en üstteki not sahnede düşer.
const NOTES = [
  { who: "Elif Şahin", when: "15:30", tag: "Biten ürün", tone: "warn" as const, subject: "Poşet", t: "Son koli açıldı, sabaha yetmez.", state: "Görev: Emre Doğan, yarın" },
  { who: "Deniz Koç", when: "14:58", tag: "Arıza", tone: "danger" as const, subject: "Barkod okuyucu", t: "Arada bağlantısı kopuyor, açıp kapatınca düzeliyor.", action: "Giderildi" },
  { who: "Selin Arslan", when: "14:45", t: "Yarın 19.00'da büyük teslimat gelecek.", state: "Okuyan: Ece Demirtaş, Zeynep Ateş" },
];
const SUMMARY = [["Plan", "6 vardiya, 47 sa"], ["Geç gelen", "Selin Arslan, 12 dk"], ["Listeler", "3 listenin 2'si tamam"]];

export default function NotesScreen() {
  return (
    <div className="@container">
      <PageHead title="Vardiya Defteri" sub="11 Aralık Cuma" />
      <div className="grid items-start gap-2.5 @min-[28rem]:grid-cols-[minmax(0,1fr)_9.5rem]">
        <Card className="divide-y divide-line overflow-hidden">
          {NOTES.map((n, k) => (
            <div key={n.when} className={clsx("p-3", k === 0 && "act bg-crema-soft/50")} style={k === 0 ? at(550) : undefined}>
              <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#1c1713]">
                <Avatar name={n.who} className="size-5 text-[8px]" />
                {n.who}
                <span className="text-[11px] font-normal tabular-nums text-muted">{n.when}</span>
                {n.tag && <Pill tone={n.tone}>{n.tag}</Pill>}
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[#3a322b]">
                {n.subject && <strong className="font-semibold text-[#1c1713]">{n.subject}. </strong>}
                {n.t}
              </p>
              {n.state && <p className={clsx("mt-1 text-[11px] text-muted", k === 0 && "act")} style={k === 0 ? at(1300) : undefined}>{n.state}</p>}
              {n.action && <div className="mt-1.5"><GhostBtn>{n.action}</GhostBtn></div>}
            </div>
          ))}
        </Card>
        <Card className="hidden overflow-hidden @min-[28rem]:block">
          <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-[#1c1713]">Gün özeti</p>
          <dl className="divide-y divide-line text-[11px]">
            {SUMMARY.map(([k, v]) => (
              <div key={k} className="px-3 py-2">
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
