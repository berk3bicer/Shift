import GuideOpening from "@/components/openings/GuideOpening";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Container } from "@/components/ui";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import HoursRuler from "@/components/visuals/HoursRuler";

// /kaynaklar/ekip-rehberi — İÇERİK SAYFASI (Tur 7, EN HASSAS SAYFA).
// DÜRÜSTLÜK ÇERÇEVESİ (Berke onaylı): kendi anketimiz/verimiz YOK.
// Bu yüzden "biz araştırdık" tonu YASAK. Burada yalnızca
// (1) resmi mevzuat, (2) üçüncü taraf/akademik araştırma atıfları kullanılır — her veri
// görünür + tıklanır kaynak linkiyle. UYDURMA anket/yüzde YOK; niteliksel gözlemler sayı
// verilmeden, gözlem tonunda anlatılır. Pilot verisi geldiğinde kendi verimizle güçlenecek.

export const metadata: Metadata = {
  title: "Ekip Yönetimi Rehberi: Kaynaklı Veriler | Shiftle",
  description:
    "Vardiyalı ekip yönetmek zor. Resmi mevzuat ve sektör verileri sorunları gösteriyor: dar kâr marjı, yüksek personel devri, İş Kanunu limitleri. Kaynaklı rehber.",
};

// Her insight: gerçek veri + görünür kaynak atfı + Shift bağlantısı. `stat` yoksa niteliksel
// (sayı uydurulmaz). Kaynak listesi sayfa altında tekrarlanır.
const INSIGHTS: {
  stat?: { prefix?: string; to: number; suffix: string };
  statLabel?: string;
  title: string;
  body: string;
  source: { label: string; url: string };
  solution: string;
  link: { href: string; label: string };
}[] = [
  {
    stat: { to: 45, suffix: " saat" },
    statLabel: "haftalık yasal çalışma sınırı",
    title: "İş Kanunu limitleri elle takip edilemeyecek kadar kritik",
    body: "4857 sayılı İş Kanunu'na göre haftalık çalışma süresi en çok 45 saattir ve günlük çalışma 11 saati aşamaz; 45 saati aşan çalışma, saat ücreti %50 zamlı fazla mesaidir. Bu limitleri kâğıt puantajla takip etmek hem hata hem yaptırım riski taşır.",
    source: { label: "4857 sayılı İş Kanunu (Md. 41, 63) — mevzuat.gov.tr", url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4857.pdf" },
    solution: "Shiftle giriş-çıkış verisinden mesaiyi otomatik hesaplar; 45 saati aşan personelde plan aşamasında uyarır, fazla mesaiyi %50 zamlı işaretler.",
    link: { href: "/moduller/giris-cikis", label: "Giriş-Çıkış & Mesai modülü" },
  },
  {
    stat: { to: 14, suffix: " gün" },
    statLabel: "beş yıla kadar çalışanın yıllık izni, en az",
    title: "Yıllık izin defterden takip edilince unutulur",
    body: "4857 sayılı İş Kanunu'na göre yıllık izin, beş yıla kadar çalışanda en az 14, beş yılı geçende 20, on beş yılı dolduranda 26 gündür. İzne rastlayan hafta tatili ve resmî tatiller izin süresinden sayılmaz; kimin ne kadar izin kullandığını gösteren kaydı işveren tutar.",
    source: { label: "4857 sayılı İş Kanunu (Md. 53, 56) — mevzuat.gov.tr", url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4857.pdf" },
    solution: "Shiftle hakkı işe giriş tarihinden ekler, tatil günlerini düşmez, kalan günü talebin yanında gösterir. Kişinin izin kartı kayıt olarak durur.",
    link: { href: "/moduller/izin", label: "İzin & Müsaitlik modülü" },
  },
  {
    stat: { prefix: "%3–", to: 9, suffix: "" },
    statLabel: "ABD restoran sektöründe ortalama net kâr marjı",
    title: "Kâr marjı dar — işgücü maliyeti sürprizi kaldırmaz",
    body: "Emek yoğun işlerde işgücü en büyük giderlerden biridir. Bir örnek: ABD restoran sektöründe ortalama net kâr marjı %3–9 bandındadır, gelirin yaklaşık üçte biri işgücüne gider. Bu kadar dar marjda planlanmamış fazla mesai, doğrudan kârdan yer.",
    source: { label: "ABD restoran sektörü kâr marjı analizi (2025, İngilizce)", url: "https://pos.toasttab.com/blog/on-the-line/average-restaurant-profit-margin" },
    solution: "Shiftle haftalık 45 saat aşıldığında uyarır ve mesaiyi İş Kanunu'na göre hesaplar — ay sonu bordro sürprizi yerine planlı işgücü maliyeti.",
    link: { href: "/moduller/vardiya", label: "Vardiya & Planlama modülü" },
  },
  {
    title: "Personel devri yüksek — her ayrılık yeniden eğitim demek",
    body: "Türkiye'de perakende ve hizmet sektörleri, personel devir hızının en yüksek seyrettiği alanlar arasında gösterilir (organize perakende üzerine akademik çalışmalar bu ilişkiyi inceler). Sürekli yeni eleman, sürekli eğitim maliyeti ve operasyon bilgisinin kapıdan çıkması demektir.",
    source: {
      label: "Ciro ve Personel Devir Hızı İlişkisi — akademik çalışma (organize perakende, Türkiye)",
      url: "https://www.researchgate.net/publication/264129664_Ciro_ve_Personel_Devir_Hizi_Iliskisi_-_Revenue_and_Turnover_Relation",
    },
    solution: "Shiftle'nin davetle katılım, şeffaf vardiya programı ve vardiya havuzu esnekliği, yeni personelin hızla uyum sağlamasını ve ekipte kalmasını hedefler.",
    link: { href: "/moduller/vardiya-havuzu", label: "Vardiya Havuzu modülü" },
  },
  {
    title: "Dağınık araçlar zaman yer: WhatsApp + Excel + kâğıt",
    body: "Bu bir istatistik değil, sahadan bir gözlem: vardiya bir WhatsApp grubunda, puantaj Excel'de, hijyen kaydı deftere tutulunca aynı bilgi üç yerde yaşar — biri güncellenir, ikisi eski kalır. Aradaki fark hata, tartışma ve kayıp zaman olarak geri döner.",
    source: { label: "Niteliksel gözlem — sayı iddiası yok", url: "" },
    solution: "Shiftle bu üç aracı tek platformda birleştirir: program yayınlanır, giriş-çıkış kaydedilir, checklist doldurulur — tek doğru kaynak.",
    link: { href: "/moduller", label: "Tüm modüller" },
  },
];

const SOURCES = [
  { label: "4857 sayılı İş Kanunu — T.C. Mevzuat Bilgi Sistemi", url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4857.pdf" },
  { label: "Average Restaurant Profit Margin — ABD restoran sektörü analizi (2025, İngilizce)", url: "https://pos.toasttab.com/blog/on-the-line/average-restaurant-profit-margin" },
  {
    label: "Ciro ve Personel Devir Hızı İlişkisi — ResearchGate (organize perakende, Türkiye)",
    url: "https://www.researchgate.net/publication/264129664_Ciro_ve_Personel_Devir_Hizi_Iliskisi_-_Revenue_and_Turnover_Relation",
  },
];

/** 100 TL'lik ciro: kaynaktaki iki oran (işgücü ~üçte bir, net marj %3–9). Kalanı "diğer giderler". */
function MarginBar() {
  return (
    <figure className="rounded-2xl border border-line p-5 sm:p-7">
      <figcaption className="font-display text-h3 text-espresso">100 TL&apos;lik satıştan geriye ne kalır?</figcaption>
      <div aria-hidden="true" className="mt-4 flex h-10 overflow-hidden rounded-lg bg-foam">
        <span className="w-[33%] bg-espresso" />
        <span className="flex-1" />
        <span className="w-[3%] bg-crema" />
        <span className="w-[6%] bg-crema-soft" />
      </div>
      <ul className="mt-4 space-y-1.5 text-sm text-espresso">
        <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-sm bg-espresso" />İşgücü: yaklaşık 33 TL</li>
        <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-sm bg-foam-2" />Diğer giderler</li>
        <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-sm bg-crema" />Net kâr: 3–9 TL (ABD restoran sektörü verisi)</li>
      </ul>
    </figure>
  );
}

export default function TeamGuidePage() {
  return (
    <main>
<GuideOpening items={INSIGHTS.map((i) => i.title)} />
      <Container className="pb-24 pt-4 sm:pb-32">

        <div className="mt-10 max-w-[68ch] border-l-2 border-crema bg-foam py-4 pl-5 pr-5">
          <p className="text-base text-espresso">
            <strong className="font-semibold">Şeffaflık notu:</strong> Bu rehberdeki veriler resmi
            mevzuata ve üçüncü taraf araştırmalara dayanır; kendi anketimiz henüz yok. Pilot
            işletmelerimizden gerçek veri geldikçe bu sayfa kendi bulgularımızla güncellenecek.
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,68ch)_minmax(0,1fr)] lg:gap-12">
        <div className="mt-12 max-w-[68ch] space-y-14 sm:mt-16 sm:space-y-16">
          {INSIGHTS.map((ins, i) => (
            <article key={ins.title} data-rise id={`bulgu-${i + 1}`} className="scroll-mt-24">
              {ins.stat && i !== 1 && (
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] font-extrabold leading-none tracking-[-0.04em] text-espresso">
                  {ins.stat.prefix ?? ""}
                  {ins.stat.to}
                  {ins.stat.suffix}
                  <span className="mt-2 block font-sans text-base font-normal tracking-normal text-muted">
                    {ins.statLabel}
                  </span>
                </p>
              )}
              {i === 0 && (
                <div className="mt-6">
                  <HoursRuler />
                </div>
              )}
              {i === 1 && <MarginBar />}
              <h2 className={`font-display text-h3 text-espresso ${ins.stat ? "mt-6" : ""}`}>{ins.title}</h2>
              <p className="mt-4 text-[1.0625rem] leading-[1.75] text-espresso/90">{ins.body}</p>
              {ins.source.url ? (
                <a
                  href={ins.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-start gap-1.5 py-2.5 text-sm text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-espresso"
                >
                  <span>Kaynak: {ins.source.label}</span>
                  <ExternalLink size={13} aria-hidden="true" className="mt-1 shrink-0" />
                </a>
              ) : (
                <p className="mt-4 text-sm text-muted">{ins.source.label}</p>
              )}
              <blockquote className="mt-6 border-l-2 border-line-strong pl-5">
                <p className="text-base text-espresso">
                  <strong className="font-semibold">Shiftle bunu nasıl çözer:</strong> {ins.solution}
                </p>
                <Link
                  href={ins.link.href}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-espresso underline underline-offset-4"
                >
                  {ins.link.label}
                </Link>
              </blockquote>
            </article>
          ))}
        </div>
          <nav aria-label="İçindekiler" className="hidden lg:block">
            <div className="sticky top-24 mt-16 border-l border-line pl-5">
              <p className="text-sm font-semibold text-espresso">Bu rehberde</p>
              <ul className="mt-2">
                {INSIGHTS.map((ins, i) => (
                  <li key={ins.title}>
                    <a href={`#bulgu-${i + 1}`} className="block py-2 text-sm text-muted hover:text-espresso">
                      {ins.title}
                    </a>
                  </li>
                ))}
                <li>
                  <a href="#kaynaklar" className="block py-2 text-sm text-muted hover:text-espresso">
                    Kaynaklar
                  </a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <section className="mt-20 max-w-[68ch] border-t border-line pt-10" aria-labelledby="kaynaklar">
          <h2 id="kaynaklar" className="scroll-mt-24 font-display text-h3 text-espresso">
            Kaynaklar
          </h2>
          <ul className="mt-5 space-y-3">
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-2 text-base text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-espresso"
                >
                  <ExternalLink size={14} aria-hidden="true" className="mt-1.5 shrink-0" />
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-muted">
            Üçüncü taraf kaynakların içerikleri kendi yayıncılarına aittir; erişim tarihi Temmuz 2026.
            Mevzuat yorumu değildir; yasal yükümlülükler için resmi metin esastır.
          </p>
        </section>
      </Container>

      <NextUp href="/moduller" title="Modüller" text="bu sorunları hangi ekran çözüyor" />

      <CtaBand title="45 saati sayan bir çizelgeyle başla." />
    </main>
  );
}
