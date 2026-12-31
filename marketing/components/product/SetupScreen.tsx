import { Check, ChevronDown } from "lucide-react";
import clsx from "clsx";
import { Card, PageHead, PrimaryBtn, at } from "./parts";

// web/components/setup/SectorPack minyatürü ("Hazır kurulumun"). Veri dışarıdan gelir: paket dosyası istemciye inmesin.

export type SetupPreview = {
  name: string;
  positions: string[];
  lists: { name: string; meta: string; type: number }[];
  /** Gösterilmeyen liste sayısı */
  more: number;
};

// Yeni işletmede panelin pozisyonlara sırayla verdiği renkler (SectorSetup.Palette).
const PALETTE = ["#0f4c81", "#b55a30", "#378661", "#5f4b8b", "#d69c2f", "#ce5b78", "#00656e", "#755139"];
const KINDS = [
  { label: "Açılış", dot: "bg-crema" },
  { label: "Kapanış", dot: "bg-pos-barista" },
  { label: "Gün içi", dot: "bg-[#7f756a]" },
];

const Box = () => (
  <span className="flex size-4 shrink-0 items-center justify-center rounded-[5px] bg-[#2e1e16] text-white">
    <Check className="size-3" strokeWidth={3.5} />
  </span>
);

function Head({ title, count }: { title: string; count: number }) {
  return (
    <p className="flex items-baseline gap-2 bg-[#f5f2ee] px-3 py-2">
      <span className="text-[13px] font-semibold text-[#1c1713]">{title}</span>
      <span className="text-[11px] tabular-nums text-muted">{count} seçili</span>
    </p>
  );
}

/** `swap`: alan sonradan değiştiyse satırlar yeniden sırayla gelir (.anim-slot); ilk görünüşte .act oynar. */
export default function SetupScreen({ data, swap = false }: { data: SetupPreview; swap?: boolean }) {
  const piece = swap ? "anim-slot" : "act";
  const step = (ms: number) => at(ms, { "--d": `${ms}ms` } as React.CSSProperties);
  return (
    <div className="@container">
      <PageHead title="Hazır kurulumun" />
      {/* Dar ekranda gerçek seçim kutusu hemen üstte durur, minyatürde yinelenmez. */}
      <p className="mb-1 text-[11px] font-medium text-[#3a322b] max-lg:hidden">İşletmenin alanı</p>
      <p className="mb-3 flex h-8 items-center justify-between gap-2 rounded-md max-lg:hidden border border-[#d6cec3] bg-white px-2.5 text-[12px] text-[#1c1713]">
        {data.name}
        <ChevronDown className="size-3.5 text-muted" />
      </p>
      <Card className="overflow-hidden">
        <Head title="Pozisyonlar" count={data.positions.length} />
        {/* En uzun alan kadar yer: alan değişince altı zıplamasın. */}
        <ul className="flex min-h-28 flex-wrap content-start gap-1.5 border-t border-line p-3 @min-[30rem]:min-h-[4.25rem]">
          {data.positions.map((p, i) => (
            <li key={`${data.name}-${p}`} className={clsx(piece, "flex h-8 items-center gap-1.5 rounded-md border border-[#2e1e16] bg-white px-2 text-[12px] font-medium text-[#1c1713]")} style={step(150 + i * 70)}>
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
              {p}
              <Check className="size-3" strokeWidth={3} />
            </li>
          ))}
        </ul>
        <div className="border-t border-line">
          <Head title="Kontrol listeleri" count={data.lists.length + data.more} />
        </div>
        <ul className="min-h-[17.5rem] divide-y divide-line border-t border-line">
          {data.lists.map((l, i) => (
            <li key={`${data.name}-${l.name}`} className={clsx(piece, "flex min-h-14 items-center gap-2.5 px-3 py-1.5")} style={step(450 + i * 90)}>
              <Box />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] leading-tight text-[#1c1713]">{l.name}</span>
                <span className="block text-[10px] leading-tight text-muted">{l.meta}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-medium text-[#3a322b]">
                <span className={clsx("size-1.5 rounded-full", KINDS[l.type]?.dot)} />
                {KINDS[l.type]?.label}
              </span>
            </li>
          ))}
        </ul>
        <p className="min-h-9 border-t border-line px-3 py-2 text-[11px] text-muted">{data.more > 0 && `ve ${data.more} liste daha`}</p>
      </Card>
      <div className="mt-3 flex justify-end">
        <PrimaryBtn className="h-8! px-3!">Seçilenleri kur</PrimaryBtn>
      </div>
    </div>
  );
}
