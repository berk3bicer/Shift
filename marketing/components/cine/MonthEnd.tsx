import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";
import Hand from "@/components/product/Hand";
import PanelFrame from "@/components/product/PanelFrame";
import Peek from "@/components/product/Peek";
import TimesheetScreen from "@/components/product/TimesheetScreen";
import { Card, at } from "@/components/product/parts";
import Fit from "./Fit";

// Ay sonu: cetvel masada, onay sorusu çalışanın telefonunda. Tek imleç "onaylıyorum"a basar, cetvelde Elif onaylar.
const PRESS = 1100;
const DONE = PRESS + 200;

const STEPS = [
  { title: "Saatler", text: "Çıkışı unutulan kayıt, kişinin adıyla en başta yazar. Hesabı bozmadan düzeltirsin." },
  { title: "Ekip onayı", text: "Herkes kendi ayına telefonundan bakar. Yanlış gün varsa seçip yazar, sen görürsün." },
  { title: "Avans ve ek ödeme", text: "Bekleyen istek varsa önüne çıkar. Taksitler kendi ayına kendiliğinden düşer." },
  { title: "Kapat", text: "Cetvel Excel'e, pusula yazıcıya hazır. Unuttuğun çıkarsa ayı yeniden açarsın." },
];

/** web TimesheetConfirm: telefonun üst kısmı yeter. */
function ConfirmPhone() {
  const btn = "flex h-10 items-center justify-center rounded-lg text-[13px] font-medium";
  return (
    <div className="mx-auto w-full max-w-[17rem] rounded-[2.25rem] bg-espresso p-2 font-sans shadow-frame">
      <div className="relative rounded-[1.75rem] bg-[#faf8f5] px-3.5 pb-4 pt-9 text-[#1c1713]">
        <span className="absolute left-1/2 top-2 h-4 w-16 -translate-x-1/2 rounded-full bg-espresso" />
        <p className="mb-2.5 text-[19px] font-semibold leading-tight tracking-[-0.02em]">Saatlerim</p>
        <Card className="p-3">
          <div>
            <p className="text-[14px] font-semibold">Aralık saatlerin doğru mu?</p>
            <p className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">184 sa</p>
            <p className="mt-1 text-[13px] font-medium underline decoration-line-strong underline-offset-4">Gün gün dökümünü aç</p>
          </div>
          <div data-cue className="mt-3 grid">
            <div className="act act-out [grid-area:1/1]" style={at(DONE)}>
            <span className={`${btn} relative bg-ok text-white`}>Doğru, onaylıyorum<Hand at={PRESS - 1100} /></span>
            <span className={`${btn} mt-2 border border-[#d6cec3] bg-white`}>Yanlışlık var</span>
            </div>
            <div className="act act-pop flex items-center justify-center gap-2 rounded-lg bg-ok-soft text-[14px] font-semibold text-[#2e6a3f] [grid-area:1/1]" style={at(DONE + 150)}>
              <Check className="size-4.5" strokeWidth={3} /> Onayladın, teşekkürler.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function MonthEnd() {
  const sheet = <TimesheetScreen approve={DONE + 400} />;
  return (
    <section id="ay-sonu" className="py-14 sm:py-24">
      <Container>
        <SectionHeading
          title="Ay sonu artık geceye kalmasın"
          lead="Eksik kayıt en başta adıyla çıkar, ekip saatini telefonundan onaylar, avans hesaptan düşer. Sana ayı kapatmak kalır."
        />
        <div className="mt-8 overflow-clip rounded-[2rem] bg-crema p-4 text-espresso sm:mt-12 sm:p-10">
          <div data-play aria-hidden="true" className="relative">
            <div className="hidden lg:block">
              <Fit width={900} max={1.2}>
                <PanelFrame active="Puantaj Cetveli">
                  {sheet}
                </PanelFrame>
              </Fit>
            </div>
            <div className="lg:hidden">
              <Peek active="Puantaj Cetveli" className="h-104">{sheet}</Peek>
            </div>
            {/* Geniş ekranda telefon panelin alt köşesine biner, adımların yanında biter. */}
            <div className="relative mt-4 lg:absolute lg:right-6 lg:top-full lg:-mt-36 lg:w-68">
              <ConfirmPhone />
            </div>
          </div>
          <ol className="mt-10 grid sm:mt-14 sm:grid-cols-2 sm:gap-x-10 lg:mt-12 lg:mr-[21rem]">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 border-t border-espresso/30 pb-5 pt-4 sm:pb-6">
                <span className="font-display text-3xl font-extrabold leading-none tracking-tight">{i + 1}</span>
                <span>
                  <h3 className="text-lg font-semibold leading-snug">{s.title}</h3>
                  <p className="mt-1.5 text-base">{s.text}</p>
                </span>
              </li>
            ))}
          </ol>
          <p className="flex flex-wrap gap-x-7">
            {[["/moduller/ay-sonu", "Ay sonu ve bordro"], ["/moduller/izin", "İzin ve müsaitlik"]].map(([href, name]) => (
              <Link key={href} href={href} className="group inline-flex min-h-11 items-center gap-1.5 font-semibold text-espresso">
                {name}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </p>
        </div>
        <p className="mt-4 max-w-[75ch] text-sm text-muted">
          Görüntülerdeki veriler örnek. Resmî bordro, vergi ve SGK hesabı mali müşavirinde kalır.
        </p>
      </Container>
    </section>
  );
}
