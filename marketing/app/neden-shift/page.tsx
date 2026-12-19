import type { Metadata } from "next";
import { COMPARISON_FULL, WHY_CARDS } from "@/lib/content";
import { Section, SectionHeading } from "@/components/ui";
import { ComparisonTable } from "@/components/WhyShift";
import CtaBand from "@/components/CtaBand";

// /neden-shift — rakipsiz anlatı: marka adı yok, iki araç KATEGORİSİNİN bıraktığı boşluk anlatılır.

export const metadata: Metadata = {
  title: "Neden Shiftle? — Operasyonun tamamı tek platformda",
  description:
    "Çoğu araç ya vardiyayı ya satışı çözer. Shiftle ikisinin arasında kalan ekip operasyonunu tek yerde toplar — İş Kanunu, KVKK ve kafe diliyle, Türkiye'ye göre.",
};

const STORY = [
  {
    name: "WhatsApp grubu ve kâğıt",
    story:
      "Başlamak kolay, büyümek zor. Vardiya bir mesajda, puantaj bir defterde, görev listesi başka bir klasörde yaşar. Aynı bilgi üç yerde durur; biri güncellenir, ikisi eski kalır.",
    gap: "Kayıt dağılır, kimse tek doğru kaynağı bilmez.",
  },
  {
    name: "Genel amaçlı vardiya uygulaması",
    story:
      "Planlamada gerçekten iyidir. Ama iş kafenin mutfak tarafına gelince sayfa biter. Çoğu başka coğrafyanın mevzuatına göre yazılmıştır: mesai hesabı oranın kurallarıyla, arayüz oranın dilinde.",
    gap: "Mutfak tarafı ve Türkiye mevzuatı dışarıda kalır.",
  },
  {
    name: "Satış ve adisyon sistemi",
    story:
      "Kasada güçlüdür: satış, rapor, e-Fatura. Ama vardiyayı kim planlıyor, açılış listesini kim dolduruyor, fazla mesai kaç saat oldu? Bu soruların cevabı sistemin dışında yaşar.",
    gap: "Ekip operasyonu boşta kalır.",
  },
];

export default function WhyShiftPage() {
  return (
    <main>
      <Section className="pb-16 sm:pb-20">
        <SectionHeading
          as="h1"
          title="Operasyonun tamamı burada."
          lead="Her araç kendi işini iyi yapar. Soru şu: kafenin ekip operasyonu için, vardiyadan mesaiye her parçayı Türkiye'ye göre çözen eksiksiz bir araç var mı? Shiftle o sorunun cevabı olsun diye yazılıyor."
        />
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Bugün ekipler neyle çalışıyor?" />
        <div className="mt-12 divide-y divide-line border-y border-line">
          {STORY.map((s) => (
            <article key={s.name} className="grid gap-4 py-8 lg:grid-cols-[18rem_1fr] lg:gap-12">
              <h3 className="font-display text-h3 text-espresso">{s.name}</h3>
              <div className="max-w-[62ch]">
                <p className="text-base text-muted">{s.story}</p>
                <p className="mt-3 border-l-2 border-crema pl-4 text-base font-medium text-espresso">{s.gap}</p>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section className="bg-foam">
        <SectionHeading
          title="Shiftle farkı"
          lead="Çekirdek ekip operasyonu tek çatıda; stok ve hijyen yol haritasında. Mesai 4857'ye göre, veri KVKK'ya göre, arayüz ekibinin konuştuğu dille."
        />
        <dl className="mt-12 grid overflow-hidden rounded-xl border border-line bg-milk sm:grid-cols-2 lg:grid-cols-4">
          {WHY_CARDS.map((c) => (
            <div
              key={c.title}
              className="border-b border-line p-6 last:border-b-0 sm:border-r sm:last:border-r-0 lg:border-b-0"
            >
              <dt className="font-display text-lg font-bold text-espresso">{c.title}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted">{c.detail}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section>
        <SectionHeading
          title="Kapsam, yan yana"
          lead="İsimlere gerek yok, kategoriler yeter. Tablo, tipik bir vardiya aracının ve tipik bir POS/adisyon sisteminin kapsamıyla Shiftle'nin kapsamını yan yana koyar."
        />
        <div className="mt-10">
          <ComparisonTable data={COMPARISON_FULL} />
        </div>
      </Section>

      <CtaBand />
    </main>
  );
}
