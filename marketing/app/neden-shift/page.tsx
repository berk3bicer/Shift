import ChaosOpening from "@/components/openings/ChaosOpening";
import type { Metadata } from "next";
import { COMPARISON_FULL, WHY_CARDS } from "@/lib/content";
import { Section, SectionHeading } from "@/components/ui";
import { ComparisonTable } from "@/components/WhyShift";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import { MessageCircle, CalendarDays, Receipt } from "lucide-react";

// /neden-shift — rakipsiz anlatı: marka adı yok, iki araç KATEGORİSİNİN bıraktığı boşluk anlatılır.

export const metadata: Metadata = {
  title: "Neden Shiftle? — Operasyonun tamamı tek platformda",
  description:
    "Çoğu araç ya vardiyayı ya satışı çözer. Shiftle ikisinin arasında kalan ekip operasyonunu tek yerde toplar — İş Kanunu uyarıları, KVKK metinleri ve ekibinin diliyle, Türkiye'ye göre.",
};

const STORY = [
  {
    icon: MessageCircle,
    name: "WhatsApp grubu ve kâğıt",
    story:
      "Başlamak kolay, büyümek zor. Vardiya bir mesajda, puantaj bir defterde, görev listesi başka bir klasörde yaşar. Aynı bilgi üç yerde durur; biri güncellenir, ikisi eski kalır.",
    gap: "Kayıt dağılır, kimse tek doğru kaynağı bilmez.",
  },
  {
    icon: CalendarDays,
    name: "Genel amaçlı vardiya uygulaması",
    story:
      "Planlamada gerçekten iyidir. Ama iş günün geri kalanına, görevlere ve kontrollere gelince sayfa biter. Çoğu başka coğrafyanın mevzuatına göre yazılmıştır: mesai hesabı oranın kurallarıyla, arayüz oranın dilinde.",
    gap: "Günlük iş takibi ve Türkiye mevzuatı dışarıda kalır.",
  },
  {
    icon: Receipt,
    name: "Satış ve kasa sistemi",
    story:
      "Kasada güçlüdür: satış, rapor, e-Fatura. Ama vardiyayı kim planlıyor, açılış listesini kim dolduruyor, fazla mesai kaç saat oldu? Bu soruların cevabı sistemin dışında yaşar.",
    gap: "Ekip operasyonu boşta kalır.",
  },
];

export default function WhyShiftPage() {
  return (
    <main>
      <ChaosOpening />

      <Section>
        <SectionHeading title="Bugün ekipler neyle çalışıyor?" />
        <div className="mt-12">
          {STORY.map((s, i) => (
            <article
              key={s.name}
              className={`mb-5 md:sticky grid gap-6 rounded-[2rem] p-7 sm:p-12 lg:grid-cols-[20rem_1fr] lg:gap-14 ${["bg-foam-2 text-espresso", "bg-crema text-espresso", "bg-terra text-milk"][i]}`}
              style={{ top: `${6 + i * 1.25}rem` }}
            >
              <h3 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-tight tracking-[-0.02em]">
                <s.icon aria-hidden="true" className="mb-4 size-12" strokeWidth={1.5} />
                {s.name}
              </h3>
              <div className="max-w-[58ch]">
                <p className="text-lead">{s.story}</p>
                <p className="mt-6 border-t-2 border-current pt-4 font-display text-h3">{s.gap}</p>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section className="bg-foam">
        <SectionHeading
          title="Shiftle farkı"
          lead="Çekirdek ekip operasyonu tek çatıda; stok yol haritasında. Mesai uyarıları 4857'ye göre, veri metinleri KVKK'ya göre hazırlandı, arayüz ekibinin konuştuğu dille."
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
          lead="İsimlere gerek yok, kategoriler yeter. Tablo, tipik bir vardiya aracının ve tipik bir satış ve kasa sisteminin kapsamıyla Shiftle'nin kapsamını yan yana koyar."
        />
        <div className="mt-10">
          <ComparisonTable data={COMPARISON_FULL} />
        </div>
      </Section>

      <NextUp href="/fiyatlar" title="Fiyat iste" text="ekibine göre söyleyelim" />

      <CtaBand title="Dağınıklığı bu hafta topla." />
    </main>
  );
}
