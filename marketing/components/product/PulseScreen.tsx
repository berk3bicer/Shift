import { Angry, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import { Card, PageHead } from "./parts";

// web/components/pulse/PulseBoard minyatürü. Örnek veri.
const FACES: Record<number, [LucideIcon, string]> = {
  1: [Angry, "text-[#a12e23]"],
  2: [Frown, "text-[#b45309]"],
  3: [Meh, "text-muted"],
  4: [Smile, "text-[#2f7d4f]"],
  5: [Laugh, "text-[#2f7d4f]"],
};
const DAYS: [string, number, string][] = [["Pzt", 4, "4"], ["Sal", 4, "4,3"], ["Çar", 2, "2,3"], ["Per", 4, "3,7"], ["Cum", 5, "4,6"]];
const ANSWERS: [string, number, string, string][] = [
  ["Selin Arslan", 5, "Çok iyi, 8 Oca", "Yeni bar düzeni işimizi hızlandırdı."],
  ["Emre Doğan", 2, "Zor, 6 Oca", "Öğlen iki kişi kaldık, yetişemedik."],
];

function Face({ score }: { score: number }) {
  const [Icon, color] = FACES[score];
  return <Icon aria-hidden="true" className={`size-5 shrink-0 ${color}`} />;
}

export default function PulseScreen() {
  return (
    <div>
      <PageHead title="Nabız ve Takdir" sub="4–10 Ocak" />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_170px]">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-5 border-b border-line">
            {DAYS.map(([day, score, avg]) => (
              <div key={day} className="flex flex-col items-center gap-1 border-l border-line py-2.5 text-[10px] first:border-l-0">
                <span className="text-muted">{day}</span>
                <Face score={score} />
                <span className="font-semibold tabular-nums text-[#1c1713]">{avg}</span>
              </div>
            ))}
          </div>
          <p className="border-b border-line bg-[#faf8f5] px-3 py-2 text-[11px] text-[#3a322b]">
            <span className="font-semibold text-[#1c1713]">6 Ocak Çarşamba:</span> 5 vardiyanın 1 tanesi boştu, Mert Aydın giriş yapmadı.
          </p>
          <ul className="divide-y divide-line">
            {ANSWERS.map(([name, score, meta, text]) => (
              <li key={name} className="flex gap-2.5 px-3 py-2.5">
                <Face score={score} />
                <div className="min-w-0 text-[11px]">
                  <p><span className="font-semibold text-[#1c1713]">{name}</span> <span className="text-muted">{meta}</span></p>
                  <p className="text-[#3a322b]">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="self-start overflow-hidden">
          <p className="border-b border-line px-3 py-2.5 text-[12px] font-semibold text-[#1c1713]">Gönderilen teşekkürler</p>
          <div className="px-3 py-2.5 text-[11px]">
            <p className="font-semibold text-[#1c1713]">Emre Doğan</p>
            <p className="text-[#3a322b]">Öğlen tek başına toparladın, eline sağlık.</p>
            <p className="mt-1 text-[10px] text-muted">Hakan Yıldız, 6 Oca vardiyası için</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
