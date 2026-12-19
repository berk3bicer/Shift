import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Container } from "@/components/ui";
import CtaBand from "@/components/CtaBand";

// /kaynaklar/kafe-rehberi — İÇERİK SAYFASI (Tur 7, EN HASSAS SAYFA).
// DÜRÜSTLÜK ÇERÇEVESİ (Berke onaylı): kendi anketimiz/verimiz YOK.
// Bu yüzden "biz araştırdık" tonu YASAK. Burada yalnızca
// (1) resmi mevzuat, (2) üçüncü taraf/akademik araştırma atıfları kullanılır — her veri
// görünür + tıklanır kaynak linkiyle. UYDURMA anket/yüzde YOK; niteliksel gözlemler sayı
// verilmeden, gözlem tonunda anlatılır. Pilot verisi geldiğinde kendi verimizle güçlenecek.

export const metadata: Metadata = {
  title: "Kafe Operasyonu Rehberi: Verilerle Ekip Yönetimi — Shiftle",
  description:
    "Bağımsız kafe işletmek zor. Resmi mevzuat ve sektör verileri sorunları gösteriyor: dar kâr marjı, yüksek personel devri, İş Kanunu limitleri. Kaynaklı rehber.",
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
    solution: "Shiftle giriş-çıkış verisinden mesaiyi otomatik hesaplar; 45 saate yaklaşan personelde plan aşamasında uyarır, fazla mesaiyi %50 zamlı işaretler.",
    link: { href: "/moduller/giris-cikis", label: "Giriş-Çıkış & Mesai modülü" },
  },
  {
    stat: { prefix: "%3–", to: 9, suffix: "" },
    statLabel: "ortalama restoran net kâr marjı",
    title: "Kâr marjı dar — işgücü maliyeti sürprizi kaldırmaz",
    body: "Sektör analizlerine göre restoran ve kafelerde ortalama net kâr marjı %3–9 bandındadır; gelirin yaklaşık üçte biri işgücüne gider. Bu kadar dar marjda planlanmamış fazla mesai, doğrudan kârdan yer.",
    source: { label: "ABD restoran sektörü kâr marjı analizi (2025, İngilizce)", url: "https://pos.toasttab.com/blog/on-the-line/average-restaurant-profit-margin" },
    solution: "Shiftle fazla mesai eşiği yaklaşırken uyarır ve mesaiyi İş Kanunu'na göre hesaplar — ay sonu bordro sürprizi yerine planlı işgücü maliyeti.",
    link: { href: "/moduller/vardiya", label: "Vardiya & Planlama modülü" },
  },
  {
    title: "Personel devri yüksek — her ayrılık yeniden eğitim demek",
    body: "Türkiye'de perakende ve hizmet sektörleri, personel devir hızının en yüksek seyrettiği alanlar arasında gösterilir; kafe ve restoranlar bu grupta yer alır (organize perakende üzerine akademik çalışmalar bu ilişkiyi inceler). Sürekli yeni eleman, sürekli eğitim maliyeti ve operasyon bilgisinin kapıdan çıkması demektir.",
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

export default function CafeGuidePage() {
  return (
    <main>
      <Container className="pb-24 pt-20 sm:pb-32 sm:pt-28">
        <header className="max-w-[44rem]">
          <h1 className="font-display text-h2 text-espresso sm:text-[clamp(2.25rem,4.4vw,3.5rem)]">
            Kafe Operasyonu Rehberi: verilerle ekip yönetimi
          </h1>
          <p className="mt-5 max-w-[62ch] text-lead text-muted">
            Bağımsız kafe işletmek zor. Sektör verileri ve mevzuat sorunları gösteriyor; Shiftle çözümü
            sunuyor. Aşağıdaki her veri, görünür kaynağıyla birlikte.
          </p>
        </header>

        <div className="mt-10 max-w-[68ch] border-l-2 border-crema bg-foam py-4 pl-5 pr-5">
          <p className="text-base text-espresso">
            <strong className="font-semibold">Şeffaflık notu:</strong> Bu rehberdeki veriler resmi
            mevzuata ve üçüncü taraf araştırmalara dayanır; kendi anketimiz henüz yok. Pilot
            kafelerimizden gerçek veri geldikçe bu sayfa kendi bulgularımızla güncellenecek.
          </p>
        </div>

        <div className="mt-16 max-w-[68ch] space-y-16">
          {INSIGHTS.map((ins) => (
            <article key={ins.title}>
              {ins.stat && (
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] font-extrabold leading-none tracking-[-0.04em] text-espresso">
                  {ins.stat.prefix ?? ""}
                  {ins.stat.to}
                  {ins.stat.suffix}
                  <span className="mt-2 block font-sans text-base font-normal tracking-normal text-muted">
                    {ins.statLabel}
                  </span>
                </p>
              )}
              <h2 className={`font-display text-h3 text-espresso ${ins.stat ? "mt-6" : ""}`}>{ins.title}</h2>
              <p className="mt-4 text-[1.0625rem] leading-[1.75] text-espresso/90">{ins.body}</p>
              {ins.source.url ? (
                <a
                  href={ins.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-start gap-1.5 text-sm text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-espresso"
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
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-espresso underline underline-offset-4"
                >
                  {ins.link.label}
                </Link>
              </blockquote>
            </article>
          ))}
        </div>

        <section className="mt-20 max-w-[68ch] border-t border-line pt-10" aria-labelledby="kaynaklar">
          <h2 id="kaynaklar" className="font-display text-h3 text-espresso">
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

      <CtaBand />
    </main>
  );
}
