import { Plus } from "lucide-react";
import { TRUST } from "@/lib/content";
import { OPERATIONS_ONLY } from "@/lib/pilot";
import { Section, SectionHeading } from "@/components/ui";
import Pricing from "@/components/Pricing";
import PriceAsk from "@/components/visuals/PriceAsk";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import { pageMeta } from "@/lib/seo";

// /fiyatlar — kişi sayısı sürgüsü + fiyat isteme formu + açık özellikler + güven kartları + SSS. Rakam yazmaz.
// SSS native <details>/<summary>: JS'siz, erişilebilir. Cevaplar panelin gerçek davranışıyla aynı kalmalı
// (SubscriptionRules.cs, SubscriptionBehavior.cs).

export const metadata = pageMeta({
  title: "Shiftle fiyatı ve 30 günlük ücretsiz deneme",
  description: 
    "Fiyat şube ve kişi sayına göre belirlenir. Kimlerin sayıldığını, kartsız denemenin nasıl başladığını ve bitince ne olduğunu öğren, fiyatını iste.",
  path: "/fiyatlar",
});

const FAQ = [
  {
    q: "Fiyat neye göre belirleniyor?",
    a: "Şube sayına ve şubelerinde çalışan kişi sayısına göre. Yukarıdaki formu doldur ya da bizi ara, fiyatını söyleyelim. Özellik paketi yok; sitede yayında olarak anlattığımız her şey açık gelir.",
  },
  {
    q: "Ücretsiz deneme nasıl işliyor?",
    a: "Hesabını kendin açarsın, kart bilgisi istemeyiz. 30 gün boyunca sitede yayında olarak anlattığımız her özellik açıktır. Bitişe 7 gün ve 1 gün kala e-posta göndeririz.",
  },
  {
    q: "Deneme bitince ne olur, para çekilir mi?",
    a: "Kartın bizde olmadığı için para çekilmez. Devam etmezsen panel salt okunur olur: kayıtlarını görür ve indirirsin, değişiklik yapamazsın. Aboneliğini başlatınca kaldığın yerden devam edersin.",
  },
  {
    q: "Nasıl ödüyorum?",
    a: "Şimdilik havale ya da EFT ile. Tutarı ve ödeme bilgilerini konuşurken veririz. Aboneyken ödemen gecikirse 7 gün daha normal kullanırsın, sonra panel salt okunur olur.",
  },
  {
    q: "Kişi sayısı nasıl hesaplanıyor?",
    a: "Her şubede hesabı açık olan kişiler sayılır. Daveti bekleyen ve pasife aldığın kişiler sayılmaz. İki şubede çalışan biri iki şubede de sayılır.",
  },
  {
    q: "Birden çok şubem varsa?",
    a: "Hepsini tek hesaptan yönetirsin. Formda şube sayını seç, fiyatını hepsi için birlikte söyleyelim.",
  },
  {
    q: "Kurulum ne kadar sürer, teknik bilgi gerekir mi?",
    a: "Yaklaşık 10 dakika: e-postanı doğrula, şubeni aç, alanına göre hazır gelen listelerden seç, ekibini davet et. Teknik bilgi gerekmez.",
  },
  {
    q: OPERATIONS_ONLY ? "Shiftle bordro ya da maaş hesabı yapar mı?" : "Shiftle resmî bordromu da hazırlar mı?",
    a: OPERATIONS_ONLY
      ? "Hayır. Shiftle ekibin vardiyasını, görevlerini, giriş-çıkışını ve çalışılan saatlerini tutar. Ücret, bordro ve vergi ya da SGK hesabı yoktur; bunlar mali müşavirinde kalır."
      : "Hayır. Saatleri, fazla mesaiyi, avansı ve kesintiyi hesaplar, cetveli ve hesap pusulasını verir. Vergi ve SGK hesabı ile resmî bordro mali müşavirinde kalır.",
  },
  {
    q: "Stok ve tedarik modülü fiyata dahil mi?",
    a: "Bu modül henüz yayında değil, planlanıyor. Hijyen defteri ise bugün herkese açık. Söylediğimiz fiyat bugün çalışan özellikler içindir.",
  },
  {
    q: "Verilerimi kim görebilir?",
    a: `Her işletme yalnızca kendi verisini görür. İşletme içinde neyin açılacağını roller belirler.${OPERATIONS_ONLY ? "" : " Ücret ve bordroyu yalnızca sahip ve yöneticiler görür."} İşlenen veriler ve hakların KVKK aydınlatma metninde yazıyor.`,
  },
];

export default function PricingPage() {
  return (
    <main>
      <PriceAsk />

      <Pricing hideHeader />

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
        {/* Geniş ekranda başlık solda sabit kalır, sorular sağda akar. */}
        <div className="grid gap-6 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
        <SectionHeading title="Sık sorulanlar" className="lg:sticky lg:top-28 lg:self-start" />
        <div className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="faq group [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-lg font-bold leading-snug text-espresso sm:py-5">
                {f.q}
                <Plus
                  size={18}
                  aria-hidden="true"
                  className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-45"
                />
              </summary>
              <p className="max-w-[62ch] pb-5 text-base text-muted">{f.a}</p>
            </details>
          ))}
        </div>
        </div>
      </Section>

      <NextUp href="/kaynaklar/ekip-rehberi" title="Ekip rehberi" text="rakamlarla ekip yönetimi" />

      <CtaBand title="Önce 30 gün kullan, sonra karar ver." />
    </main>
  );
}
