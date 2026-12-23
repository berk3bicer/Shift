import { ArrowRight, Camera } from "lucide-react";
import clsx from "clsx";
import Hand from "./Hand";
import { Avatar, Card, PageHead, Pill, PrimaryBtn, at } from "./parts";

// web TaskBoard minyatürü. "Espresso makinesi temizliği" sahne görününce Tamamlandı'ya geçer.
type T = { title: string; who: string; tone: "danger" | "warn" | "neutral"; prio: string; photo?: boolean };
const COLS: { label: string; dot: string; tasks: T[] }[] = [
  {
    label: "Yapılacak",
    dot: "bg-[#7f756a]",
    tasks: [
      { title: "Süt buzdolabı sıcaklık kontrolü", who: "Deniz Koç", tone: "danger", prio: "Acil" },
      { title: "Cumartesi kampanya afişi", who: "Zeynep Ateş", tone: "neutral", prio: "Orta" },
    ],
  },
  {
    label: "Devam ediyor",
    dot: "bg-[#2b5c8a]",
    tasks: [{ title: "Vitrin tatlılarını yenile", who: "Selin Arslan", tone: "warn", prio: "Yüksek" }],
  },
  {
    label: "Tamamlandı",
    dot: "bg-[#2f6b41]",
    tasks: [
      { title: "Espresso makinesi temizliği", who: "Elif Şahin", tone: "warn", prio: "Yüksek", photo: true },
      { title: "Kasa açılışı", who: "Mert Aydın", tone: "neutral", prio: "Orta", photo: true },
    ],
  },
];

export default function TasksScreen() {
  return (
    <div className="@container">
      <PageHead title="Görevler" sub="Ekibe iş ata, ilerlemeyi takip et">
        <PrimaryBtn>Görev ekle</PrimaryBtn>
      </PageHead>
      <div className="grid gap-2.5 @min-[30rem]:grid-cols-3">
        {COLS.map((c, ci) => (
          <div key={c.label} className={clsx("rounded-lg bg-[#efebe5] p-1.5", ci === 1 && "hidden @min-[30rem]:block")}>
            <p className="flex items-center gap-1.5 px-1.5 pb-1.5 pt-1 text-[11px] font-semibold text-[#1c1713]">
              <span className={clsx("size-1.5 rounded-full", c.dot)} />
              {c.label}
              <span className="font-normal tabular-nums text-muted">{c.tasks.length}</span>
            </p>
            <div className="space-y-1.5">
              {c.tasks.map((t, ti) => {
                const moved = ci === 2 && ti === 0;
                return (
                  <Card key={t.title} className={clsx("space-y-1.5 p-2.5", moved && "act act-left relative")} style={moved ? at(700) : undefined}>
                    <p className="text-[12px] font-medium leading-snug text-[#1c1713]">{t.title}</p>
                    {moved && <Hand at={700} carry />}
                    <Pill tone={t.tone}>{t.prio}</Pill>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted">
                      <Avatar name={t.who} className="size-5 text-[8px]" />
                      <span className="flex-1">{t.who}</span>
                      {t.photo ? <Camera className="size-3.5 text-[#2f6b41]" /> : <ArrowRight className="size-3.5" />}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
