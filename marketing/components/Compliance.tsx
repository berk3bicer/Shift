import { BedDouble, Palmtree, Scale, ShieldCheck } from "lucide-react";
import { Section, SectionHeading } from "@/components/ui";
import PaySlip from "@/components/product/PaySlip";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// "Kurallar senin aklında değil, sistemde": solda Elif'in hesap pusulası (product/PaySlip),
// sağda dört kural (kart değil liste).
const RULES = [
  {
    icon: Scale,
    title: "Haftalık 45 saat ve fazla mesai",
    text: OPERATIONS_ONLY ? "45 saati aşan çalışma otomatik işaretlenir; ay sonunda hesap makinesi açmazsın." : "45 saati aşan çalışma otomatik işaretlenir ve %50 zamlı hesaplanır; ay sonunda hesap makinesi açmazsın.",
  },
  {
    icon: BedDouble,
    title: "Günlük 11 saat ve dinlenme uyarısı",
    text: "Günlük 11 saat aşımı ve iki vardiya arası dinlenme ihlali, çizelgeyi kurarken uyarı olarak karşına çıkar.",
  },
  {
    icon: Palmtree,
    title: "Yıllık izin hakkı",
    text: "Hak işe giriş tarihinden hesaplanır. Hafta tatili ve resmî tatil izinden düşmez, kalan gün talebin yanında yazar.",
  },
  {
    icon: ShieldCheck,
    title: "Personel verisi",
    text: OPERATIONS_ONLY ? "Her işletme yalnızca kendi verisini görür. Personel kendi kayıtlarını, yönetici rolünün izin verdiğini görür." : "Avansı, kesintiyi ve saat ücretini yalnız sahip yazar. Personel sadece kendi saatini, izin verirsen kendi kazancını görür.",
  },
];

export default function Compliance() {
  return (
    <Section className="bg-foam">
      <SectionHeading
        title="Kurallar senin aklında değil, sistemde"
        lead="Shiftle çalışma sürelerini 4857 sayılı İş Kanunu limitlerine göre denetler; uyarıları plan yayınlanmadan görürsün."
      />

      <div className={OPERATIONS_ONLY ? "mt-8 sm:mt-14" : "mt-8 grid items-start gap-8 sm:mt-14 sm:gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20"}>
        {!OPERATIONS_ONLY && (
          <div data-play className="rounded-2xl border border-line bg-milk p-5 font-sans shadow-frame sm:p-8">
            <PaySlip />
          </div>
        )}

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
