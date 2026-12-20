import { Camera } from "lucide-react";
import { Card, PageHead, Pill, PrimaryBtn } from "./parts";

type T = { title: string; who: string; tone: "danger" | "warn" | "neutral"; prio: string; due: string; photo?: boolean };

const COLS: { label: string; tasks: T[] }[] = [
  {
    label: "Yapılacak",
    tasks: [
      { title: "Süt buzdolabı sıcaklık kontrolü", who: "Deniz Koç", tone: "danger", prio: "Acil", due: "Bugün 12:00" },
      { title: "Vitrin tatlıları yenile", who: "Selin Arslan", tone: "warn", prio: "Yüksek", due: "Bugün 14:00" },
      { title: "Cumartesi kampanya afişi", who: "Zeynep Ateş", tone: "neutral", prio: "Normal", due: "12 Ara" },
    ],
  },
  {
    label: "Devam ediyor",
    tasks: [
      { title: "Espresso makinesi temizliği", who: "Elif Şahin", tone: "warn", prio: "Yüksek", due: "Bugün 11:00" },
      { title: "Stok sayımı: kahve çekirdeği", who: "Mert Aydın", tone: "neutral", prio: "Normal", due: "Bugün 16:00" },
    ],
  },
  {
    label: "Tamamlandı",
    tasks: [
      { title: "Kasa açılışı", who: "Mert Aydın", tone: "neutral", prio: "Normal", due: "08:05", photo: true },
      { title: "Teras masaları silindi", who: "Emre Doğan", tone: "neutral", prio: "Normal", due: "08:20", photo: true },
      { title: "Çöpler çıkarıldı", who: "Hakan Yıldız", tone: "neutral", prio: "Normal", due: "07:50" },
    ],
  },
];

export default function TasksScreen() {
  return (
    <div>
      <PageHead title="Görevler" sub="Bugün 8 görev">
        <PrimaryBtn>Görev ekle</PrimaryBtn>
      </PageHead>
      <div className="grid gap-2.5 md:grid-cols-3">
        {COLS.map((c, ci) => (
          <div key={c.label} className={ci > 0 ? "hidden md:block" : undefined}>
            <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
              <span className="text-[11px] font-semibold text-[#1c1713]">{c.label}</span>
              <span className="text-[10px] tabular-nums text-muted">{c.tasks.length}</span>
            </div>
            <div className="space-y-1.5 rounded-lg bg-[#f5f2ee] p-1.5">
              {c.tasks.map((t) => (
                <Card key={t.title} className="space-y-1.5 p-2">
                  <p className="text-[11px] font-medium leading-snug text-[#1c1713]">{t.title}</p>
                  <div className="flex items-center justify-between gap-1">
                    <Pill tone={t.tone === "danger" ? "danger" : t.tone === "warn" ? "warn" : "neutral"}>{t.prio}</Pill>
                    {t.photo && <Camera className="size-3 text-[#7f756a]" />}
                  </div>
                  <p className="flex justify-between gap-1 text-[10px] text-muted">
                    <span className="truncate">{t.who}</span>
                    <span className="shrink-0 tabular-nums">{t.due}</span>
                  </p>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
