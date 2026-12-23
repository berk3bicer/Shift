import { BedDouble, Scale, ShieldCheck } from "lucide-react";
import { Section, SectionHeading } from "@/components/ui";
import { at } from "@/components/product/parts";

// "Kurallar senin aklında değil, sistemde": solda mesai özeti fişi (net tipografi + çizgiler),
// sağda üç kural (kart değil liste). Tutarlar örnek hesaptır (saat ücreti ₺200).
const ROWS = [
  { label: "Normal çalışma", detail: "172 saat × ₺200,00", amount: "₺34.400,00" },
  { label: "Fazla mesai", detail: "Haftalık 45 saati aşan 12 saat, %50 zamlı × ₺300,00", amount: "₺3.600,00" },
  { label: "Gece çalışması", detail: "16 saat × ₺40,00", amount: "₺640,00" },
];

const RULES = [
  {
    icon: Scale,
    title: "Haftalık 45 saat ve fazla mesai",
    text: "45 saati aşan çalışma otomatik işaretlenir ve %50 zamlı hesaplanır; ay sonunda hesap makinesi açmazsın.",
  },
  {
    icon: BedDouble,
    title: "Günlük 11 saat ve dinlenme uyarısı",
    text: "Günlük 11 saat aşımı ve iki vardiya arası dinlenme ihlali, çizelgeyi kurarken uyarı olarak karşına çıkar.",
  },
  {
    icon: ShieldCheck,
    title: "Personel verisi",
    text: "Bordroyu sahip ve yöneticiler açar, saat ücretini yalnız sahip değiştirir. Personel sadece kendi saatini, izin verirsen kendi kazancını görür.",
  },
];

export default function Compliance() {
  return (
    <Section className="bg-foam">
      <SectionHeading
        title="Kurallar senin aklında değil, sistemde"
        lead="Shiftle mesaiyi 4857 sayılı İş Kanunu'na göre baştan kurgular; uyarıları plan yayınlanmadan görürsün."
      />

      <div className="mt-8 grid items-start gap-8 sm:mt-14 sm:gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
        <div data-play className="rounded-2xl border border-line bg-milk p-5 font-sans shadow-frame sm:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
            <div>
              <p className="text-lg font-semibold text-espresso">Elif Şahin</p>
              <p className="text-sm text-muted">Barista</p>
            </div>
            <p className="text-sm font-medium text-muted">Aralık 2026</p>
          </div>

          <dl className="divide-y divide-line">
            {ROWS.map((r, i) => (
              <div key={r.label} className="act flex items-baseline justify-between gap-6 py-4" style={at(200 + i * 380)}>
                <div className="min-w-0">
                  <dt className="text-[0.9375rem] font-medium text-espresso">{r.label}</dt>
                  <dd className="mt-0.5 text-sm text-muted">{r.detail}</dd>
                </div>
                <p className="shrink-0 text-[0.9375rem] font-medium tabular-nums text-espresso">{r.amount}</p>
              </div>
            ))}
          </dl>

          <div className="flex items-baseline justify-between gap-6 border-t-2 border-espresso pt-5">
            <p className="text-base font-semibold text-espresso">Toplam</p>
            <p className="act act-pop text-2xl font-bold tabular-nums tracking-[-0.02em] text-espresso" style={at(1500)}>₺38.640,00</p>
          </div>
          <p className="mt-4 text-xs text-muted">Örnek hesap. Tutarlar saat ücretine göre değişir.</p>
        </div>

        <ul className="divide-y divide-line-strong border-y border-line-strong">
          {RULES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4 py-6">
              <Icon size={22} strokeWidth={1.75} className="mt-0.5 shrink-0 text-espresso" aria-hidden="true" />
              <div>
                <h3 className="font-display text-h3 text-espresso">{title}</h3>
                <p className="mt-1.5 max-w-[48ch] text-base text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
