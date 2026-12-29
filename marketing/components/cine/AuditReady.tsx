import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, Camera, Check, Printer, TriangleAlert } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";
import { OPERATIONS_ONLY } from "@/lib/pilot";
import Hand from "@/components/product/Hand";
import { Pill, at } from "@/components/product/parts";

// Denetime hazırlık: işletme denetçinin baktığı maddeleri kendi listesine yazar, ekip düzenli bakar, döküm hazır durur.
// Ekranlar üründen: kontrol listesi (ChecklistRunCard) ve hijyen defterinin baskısı (LogbookBoard). Örnek veri.
// Denetimin sonucu için söz verilmez; maddeleri ve sınırları işletme belirler.

const paper = "rounded-2xl bg-white font-sans text-[#1c1713] shadow-frame";

const ITEMS: { text: string; note: string; photo?: boolean; failed?: boolean }[] = [
  { text: "Son kullanma tarihleri", note: "Zeynep Ateş, 10:12" },
  { text: "Açılmış ürünlerin etiketi", note: "Zeynep Ateş, 10:15" },
  { text: "Soğuk dolap sıcaklığı", note: "3,6 °C, Zeynep Ateş, 10:17" },
  { text: "Çalışma yüzeyleri", note: "Zeynep Ateş, 10:21", photo: true },
  { text: "El yıkama lavabosunda sabun ve havlu", note: "Zeynep Ateş, 10:23" },
  { text: "Yangın tüpünün kontrol tarihi", note: "Yapılamadı: tarihi geçmiş, servis çağrıldı", failed: true },
];

// Denetçi soru sormaz, kendi bakar: baktığı yer ve o yerin önceden nasıl hazır tutulduğu.
const ALL_CHECKS = [
  { look: "Dolap ve vitrin", ready: "Dereceler listeyle ölçülür. Koyduğun sınır aşılırsa haberin olur, denetimi beklemeden düzeltirsin." },
  { look: "Etiket ve tarihler", ready: "Son kullanma tarihlerine seçtiğin günlerde bakılır. Liste bitmezse sana haber gelir." },
  { look: "Çalışma alanı ve lavabo", ready: "Temizlik maddesini fotoğrafla kapattırırsın, yapıldığını kendi gözünle görürsün." },
  { look: "Ekibin belgeleri", ready: "Hijyen eğitimi eksik olan ya da süresi dolan, tek tabloda önüne çıkar." },
];

// Pilot modunda belge ve fotoğraf yok: aynı sıra, panelde olan şeylerle.
const CHECKS = OPERATIONS_ONLY
  ? [
      ALL_CHECKS[0],
      ALL_CHECKS[1],
      { look: "Çalışma alanı ve lavabo", ready: "Temizlik maddesini listeyle kapattırırsın; kimin, ne zaman yaptığı kayıtta kalır." },
      { look: "Ekibin eğitimi", ready: "Kim hangi iş kartını tamamladı, tek tabloda önüne çıkar." },
    ]
  : ALL_CHECKS;

function OwnList() {
  return (
    <div className={clsx(paper, "p-4 sm:p-6")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold leading-tight">Ön denetim</p>
          <p className="mt-1 text-[13px] text-muted">Her cuma, müdüre düşer</p>
        </div>
        <span className="act act-pop" style={at(2700)}>
          <Pill tone="ok" className="min-h-6! px-2! text-[12px]!"><Check className="size-3" strokeWidth={3} /> Tamamlandı</Pill>
        </span>
      </div>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {ITEMS.map((item, k) => {
          const delay = item.failed ? 2300 : 200 + k * 220;
          return (
            <li key={item.text} className="flex items-center gap-3 py-2.5">
              <span className="relative size-6 shrink-0 rounded-md border border-[#d6cec3]">
                <span
                  className={clsx("act act-pop absolute -inset-px flex items-center justify-center rounded-md text-white", item.failed ? "bg-[#b45309]" : "bg-[#2f6b41]")}
                  style={at(delay)}
                >
                  {item.failed ? <TriangleAlert className="size-3.5" strokeWidth={2.5} /> : <Check className="size-4" strokeWidth={3} />}
                </span>
                {item.failed && <Hand at={1150} />}
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-[14px] font-medium">{item.text}</span>
                <span className={clsx("act block text-[13px] tabular-nums", item.failed ? "font-medium text-warn-ink" : "text-muted")} style={at(delay)}>{item.note}</span>
              </span>
              {item.photo && <Camera className="size-4 shrink-0 text-muted" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PrintedLog() {
  const rows = [
    { day: "4 Ara Cum", temp: "4,1", rest: "5/5 yapıldı" },
    { day: "11 Ara Cum", temp: "3,6", rest: "4/5 yapıldı" },
  ];
  return (
    <div className="act act-sheet rounded-sm bg-white p-5 font-sans text-[#1c1713] shadow-frame sm:p-7" style={at(3000)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[17px] font-semibold leading-tight">Sıcaklık ve hijyen kayıtları</p>
          <p className="mt-1 text-[13px] text-muted">Aralık 2026</p>
        </div>
        <Printer className="size-5 shrink-0 text-muted" />
      </div>
      <table className="mt-4 w-full text-left text-[13px] tabular-nums">
        <thead className="border-y border-line text-muted">
          <tr>
            <th className="py-2 pr-2 font-medium">Gün</th>
            <th className="py-2 pr-2 font-medium">Soğuk dolap (°C)</th>
            <th className="py-2 font-medium">Diğer işler</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.day}>
              <td className="py-2.5 pr-2">{r.day}</td>
              <td className="py-2.5 pr-2 font-semibold">{r.temp}</td>
              <td className="py-2.5">{r.rest}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-[13px] font-semibold">Yapılamayanlar</p>
      <p className="mt-1 text-[13px] leading-snug">
        11 Ara, yangın tüpünün kontrol tarihi
        <span className="block text-muted">Tarihi geçmiş, servis çağrıldı. Zeynep Ateş</span>
      </p>
      <div className="mt-7 grid grid-cols-2 gap-6 text-[13px] text-muted">
        <span className="border-t border-espresso pt-1.5">Kontrol eden</span>
        <span className="border-t border-espresso pt-1.5">İmza</span>
      </div>
    </div>
  );
}

export default function AuditReady() {
  return (
    <section id="denetim" className="py-14 sm:py-24">
      <Container>
        <SectionHeading
          title="Denetçiden önce sen denetle"
          lead="Denetçinin nelere baktığını deneyiminle biliyorsun. O maddeleri bir kez listeye yaz, ekibin düzenli kontrol etsin. Eksikler denetim günü değil, düzeltecek vaktin varken ortaya çıksın."
        />
        <div className="stage mt-8 overflow-clip rounded-[2rem] bg-night p-4 text-milk sm:mt-12 sm:p-10">
          <div data-play aria-hidden="true" className="grid items-center gap-4 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
            <OwnList />
            <PrintedLog />
          </div>
          <h3 className="mt-10 px-1 font-display text-[clamp(1.5rem,2.6vw,2.25rem)] font-bold leading-tight tracking-[-0.025em] sm:mt-14 sm:px-0">
            Denetçinin baktığı her yere önce sen bak
          </h3>
          <ul className="mt-5 grid px-1 sm:mt-7 sm:grid-cols-2 sm:gap-x-10 sm:px-0 lg:grid-cols-4 lg:gap-x-8">
            {CHECKS.map((a) => (
              <li key={a.look} className="border-t border-espresso-line pb-5 pt-4 sm:pb-6">
                <p className="text-lg font-semibold leading-snug">{a.look}</p>
                <p className="mt-1.5 text-base text-foam-ink">{a.ready}</p>
              </li>
            ))}
          </ul>
          <p className="flex flex-wrap gap-x-7 px-1 sm:px-0">
            {(OPERATIONS_ONLY ? [["/moduller/hijyen", "Hijyen defteri"], ["/moduller/egitim-beceri", "Eğitim ve beceri"], ["/moduller/gorev", "Kontrol listeleri"]] : [["/moduller/hijyen", "Hijyen defteri"], ["/moduller/belge-takibi", "Belge takibi"], ["/moduller/gorev", "Kontrol listeleri"]]).map(([href, name]) => (
              <Link key={href} href={href} className="group inline-flex min-h-11 items-center gap-1.5 font-semibold text-crema">
                {name}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </p>
        </div>
        <p className="mt-4 max-w-[75ch] text-sm text-muted">
          Görüntülerdeki veriler örnek. Maddeleri ve sınır değerlerini sen ya da danışmanın belirler; Shiftle kaydı düzenli tutmana yardım eder.
        </p>
      </Container>
    </section>
  );
}
