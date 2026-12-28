import { Angry, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import { Card, PageHead, at } from "./parts";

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
  ["Selin Arslan", 5, "Çok iyi, 11 Ara", "Yeni depo düzeni işimizi hızlandırdı."],
  ["Hakan Yıldız", 2, "Zor, 9 Ara", "Öğlen iki kişi kaldık, yetişemedik."],
];

export function Face({ score, className = "size-6" }: { score: number; className?: string }) {
  const [Icon, color] = FACES[score];
  return <Icon aria-hidden="true" className={`shrink-0 ${className} ${color}`} />;
}

export default function PulseScreen() {
  return (
    <div className="@container">
      <PageHead title="Nabız ve Takdir" sub="7–13 Aralık" />
      <div className="grid gap-2.5 @min-[30rem]:grid-cols-[minmax(0,1fr)_170px]">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-5 border-b border-line">
            {DAYS.map(([day, score, avg], k) => (
              <div key={day} className="flex flex-col items-center gap-1 border-l border-line py-2.5 text-[11px] first:border-l-0">
                <span className="text-muted">{day}</span>
                <span className="act act-pop" style={at(350 + k * 130)}><Face score={score} /></span>
                <span className="font-semibold tabular-nums text-[#1c1713]">{avg}</span>
              </div>
            ))}
          </div>
          <p className="border-b border-line bg-[#faf8f5] px-3 py-2 text-[12px] text-[#3a322b]">
            <span className="font-semibold text-[#1c1713]">9 Aralık Çarşamba:</span> 5 vardiyanın 1 tanesi boştu, 1 kişi geç geldi.
          </p>
          <ul className="divide-y divide-line">
            {ANSWERS.map(([name, score, meta, text]) => (
              <li key={name} className="flex gap-2.5 px-3 py-2.5">
                <Face score={score} />
                <div className="min-w-0 text-[12px]">
                  <p><span className="font-semibold text-[#1c1713]">{name}</span> <span className="text-muted">{meta}</span></p>
                  <p className="text-[#3a322b]">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="act self-start overflow-hidden" style={at(1300)}>
          <p className="border-b border-line px-3 py-2.5 text-[12px] font-semibold text-[#1c1713]">Gönderilen teşekkürler</p>
          <div className="px-3 py-2.5 text-[12px]">
            <p className="font-semibold text-[#1c1713]">Hakan Yıldız</p>
            <p className="text-[#3a322b]">Öğlen tek başına toparladın, eline sağlık.</p>
            <p className="mt-1 text-[10px] text-muted">Zeynep Ateş, 9 Ara vardiyası için</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
