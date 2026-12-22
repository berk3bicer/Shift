import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { TRUST } from "@/lib/content";
import { Section, SectionHeading } from "@/components/ui";
import PlanPicker from "@/components/visuals/PlanPicker";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";

// /fiyatlar — landing'deki Pricing bileşeni (spec 12.3 birebir) + güven kartları + SSS (Tur 7).
// SSS native <details>/<summary> — JS'siz, erişilebilir, reduced-motion sorunu yok.
// Cevaplar DÜRÜST: yakında/planlanan modüller "gelince pakete dahil olur" diye anlatılır, "var" denmez.

export const metadata: Metadata = {
  title: "Fiyatlar — Shiftle",
  description:
    "Şube başına aylık fiyatlandırma: Başlangıç 499 TL, Büyüme 999 TL, Pro 1.799 TL. Gizli ücret yok, zorunlu üst paket yok. Pilot dönemi ücretsiz.",
};

const FAQ = [
  {
    q: "Fiyat şube başına mı, kişi başına mı?",
    a: "Şube başına, aylık. Paketler kullanıcı aralığıyla ayrılır: Başlangıç 1–10, Büyüme 1–30, Pro sınırsız kullanıcı. Kişi başına gizli ücret yok.",
  },
  {
    q: "Kurulum ne kadar sürer, teknik bilgi gerekir mi?",
    a: "Yaklaşık 10 dakika: şubeni aç, pozisyonları seç, ekibini davet linkiyle çağır. Teknik bilgi gerekmez — ilk vardiya programını aynı gün yayınlayabilirsin.",
  },
  {
    q: "Pilot programı nedir, gerçekten ücretsiz mi?",
    a: "İlk kafelerle birebir çalışıyoruz: kurulumdan ilk vardiyaya kadar yanında oluruz. Pilot dönemi tamamen ücretsiz ve taahhütsüz — Ücretsiz başla ile hesabını aç, kurulumda yanındayız.",
  },
  {
    q: "Stok, tedarik ve hijyen modülleri fiyata dahil mi?",
    a: "Bu modüller henüz yayında değil — stok ve tedarik yakında, hijyen/HACCP ise planlanıyor. Yayınlandıklarında tabloda göründükleri pakete ek ücretsiz dahil olacaklar. Bugün çalışan çekirdek: vardiya, görev/checklist, giriş-çıkış & mesai, vardiya havuzu ve duyurular.",
  },
  {
    q: "Verilerimi kim görebilir?",
    a: "Her işletme yalnızca kendi verisini görür. İşletme içinde neyin açılacağını roller belirler: ücret ve bordroyu yalnızca sahip ve yöneticiler görür. İşlenen veriler ve hakların KVKK aydınlatma metninde yazıyor.",
  },
  {
    q: "Paket değiştirmek istersem?",
    a: "İstediğin an üst pakete geçebilirsin; zorunlu üst paket ya da zorla yükseltme yok. İhtiyacın kadar modül, ihtiyacın kadar ödeme.",
  },
];

export default function PricingPage() {
  return (
    <main>
      <PlanPicker />

      <Section className="pt-0 sm:pt-0">
        <dl className="grid overflow-hidden rounded-xl border border-line md:grid-cols-3">
          {TRUST.map((t) => (
            <div key={t.title} className="border-b border-line p-6 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
              <dt className="font-display text-lg font-bold text-espresso">{t.title}</dt>
              <dd className="mt-2 text-base text-muted">{t.detail}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Sık sorulanlar" />
        <div className="mt-10 max-w-[48rem] divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="faq group py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold text-espresso">
                {f.q}
                <Plus
                  size={18}
                  aria-hidden="true"
                  className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-45"
                />
              </summary>
              <p className="mt-3 max-w-[62ch] text-base text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <NextUp href="/kaynaklar/kafe-rehberi" title="Kafe rehberi" text="rakamlarla ekip yönetimi" />

      <CtaBand title="Paketini sonra seç, önce bir hafta kur." />
    </main>
  );
}
