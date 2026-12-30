import Link from "next/link";
import { Download } from "lucide-react";
import example from "@/lib/schedule-example.json";
import { pageMeta } from "@/lib/seo";
import { Container, Section, SectionHeading, buttonClass } from "@/components/ui";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";

// /kaynaklar/vardiya-cizelgesi — ücretsiz Excel çizelgesi. Örnek hafta lib/schedule-example.json'dan gelir;
// indirilen dolu dosya da aynı veriden üretilir (scripts/make-schedule-xlsx.mjs). Örnek değişince dosyalar yeniden üretilir.
// Dosya Shiftle'ye yüklenmez; öyleymiş gibi yazılmaz.

export const metadata = pageMeta({
  title: "Haftalık vardiya çizelgesi: ücretsiz Excel dosyası | Shiftle",
  description:
    "Boş ve doldurulmuş haftalık vardiya çizelgesini üyelik istemeden Excel olarak indir. Gece yarısını geçen vardiyayı ve molayı hesaplar, eksik satırı işaretler.",
  path: "/kaynaklar/vardiya-cizelgesi",
});

const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hours = (min: number) => (min / 60).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

type Shift = (typeof example.shifts)[number] & { nextDay?: boolean };
const SHIFTS = example.shifts as Shift[];
const net = (s: Shift) => minutes(s.end) + (s.nextDay ? 1440 : 0) - minutes(s.start) - s.break;

const SUMS = [
  { title: "Gündüz vardiyası", line: "08:00–16:00, 30 dakika mola", result: "7,5 saat", text: "Bitişten başlangıç çıkar, mola düşer." },
  { title: "Gece yarısını geçen", line: "22:00–02:00, 30 dakika mola", result: "3,5 saat", text: "Tarih, vardiyanın başladığı gündür. “Ertesi gün biter” sütununda Evet seçilir." },
  { title: "Aynı gün iki parça", line: "10:00–14:00 ve 18:00–22:00", result: "8 saat", text: "İki ayrı satır yazılır. Aradaki boşluk çalışma sayılmaz." },
];

const CHECKS = [
  ["Eksik bilgi", "Tarih, kişi, başlangıç ya da bitiş boş."],
  ["Saat", "Bitiş başlangıçtan önce ya da aynı, ertesi gün de seçilmemiş."],
  ["Mola", "Mola eksi yazılmış ya da vardiyadan uzun."],
  ["Çakışma", "Aynı kişinin iki vardiyası üst üste biniyor."],
];

const DAY_AFTER = [
  ["Plan", "Kasa, 08:00–16:00", "16:00 planlanan bitiştir, gerçekleşen çıkış değil."],
  ["Kayıt", "Giriş 08:04, çıkış boş", "Boş çıkıştan çalışma süresi hesaplanmaz."],
  ["Kontrol", "Çıkış sorulacak, süre bekliyor", "Sıfır saat de yazma, 16:00’yı kendiliğinden de doldurma."],
];

const file = (name: string) => `/dosyalar/${name}.xlsx`;

export default function SchedulePage() {
  return (
    <main>
      <Shell className="bg-foam-2">
        <Container className="py-9 text-espresso sm:py-16">
          <h1 className="max-w-[16ch] break-words font-display text-mega">
            <Words text="Haftalık vardiya çizelgesi, Excel olarak." />
          </h1>
          <p className="anim-enter mt-5 max-w-[58ch] text-lead font-medium sm:mt-6" style={{ animationDelay: "300ms" }}>
            Vardiyaları satır satır yaz, haftanın tablosu kendiliğinden dolsun. Dosya net saati hesaplar, eksik ya da çakışan satırı işaretler. Üyelik istemez, makro içermez.
          </p>
          <div className="anim-enter mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:gap-3" style={{ animationDelay: "380ms" }}>
            <a href={file("vardiya-cizelgesi-bos")} download className={buttonClass({ size: "lg" })}>
              Boş çizelgeyi indir
              <Download aria-hidden="true" />
            </a>
            <a href={file("vardiya-cizelgesi-ornek")} download className={buttonClass({ size: "lg", variant: "secondary" })}>
              Dolu örneği indir
              <Download aria-hidden="true" />
            </a>
          </div>

          <div className="mt-8 rounded-[1.75rem] bg-milk p-4 sm:mt-12 sm:p-7">
            {/* Telefonda her kişi kendi bloğuna döner; boş günler gizlenir, yana kaydırma yok. */}
            <table className="w-full table-fixed text-sm max-lg:block">
              <caption className="pb-4 text-left max-lg:block">
                <span className="block font-display text-h3">Örnek hafta</span>
                <span className="mt-1 block text-sm text-muted">Kurgusal şube ve kayıtlar, 4–10 Ocak 2027. Dolu dosyanın içindeki haftanın aynısı.</span>
              </caption>
              <thead className="max-lg:sr-only">
                <tr className="border-b-2 border-espresso text-left align-bottom">
                  <th scope="col" className="w-[8.5rem] py-2.5 pr-2 font-semibold">Kişi</th>
                  {DAYS.map((d) => (
                    <th key={d} scope="col" className="py-2.5 pr-2 font-semibold">{d}</th>
                  ))}
                  <th scope="col" className="w-20 py-2.5 text-right font-semibold">Net saat</th>
                </tr>
              </thead>
              <tbody className="max-lg:block">
                {example.people.map((p) => {
                  const mine = SHIFTS.filter((s) => s.person === p);
                  return (
                    <tr key={p} className="border-b border-line align-top last:border-0 max-lg:relative max-lg:block max-lg:py-4">
                      <th scope="row" className="py-3 pr-2 text-left font-semibold max-lg:block max-lg:p-0 max-lg:pb-2 max-lg:text-base">{p}</th>
                      {DAYS.map((d, i) => {
                        const list = mine.filter((s) => s.day === i);
                        return (
                          <td key={d} className={list.length ? "py-3 pr-2 max-lg:flex max-lg:justify-between max-lg:gap-4 max-lg:p-0 max-lg:py-1.5" : "py-3 pr-2 max-lg:hidden"}>
                            <span aria-hidden="true" className="text-muted lg:hidden">{d}</span>
                            <span className="space-y-1.5 max-lg:text-right">
                              {list.map((s) => (
                                <span key={s.start} className="block tabular-nums">
                                  {s.start}–{s.end} <span className="text-muted lg:block">{s.job}</span>
                                </span>
                              ))}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-3 text-right font-semibold tabular-nums max-lg:absolute max-lg:right-0 max-lg:top-4 max-lg:p-0">
                        {hours(mine.reduce((t, s) => t + net(s), 0))}
                        <span className="lg:hidden"> saat</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Container>
      </Shell>

      <Section>
        <SectionHeading title="Net saat nasıl hesaplanıyor?" />
        <ul className="mt-8 grid sm:mt-12 md:grid-cols-3 md:gap-x-10 lg:gap-x-14">
          {SUMS.map((s) => (
            <li key={s.title} className="border-t border-line-strong py-5 sm:py-6">
              <h3 className="font-display text-h3 text-espresso">{s.title}</h3>
              <p className="mt-2 text-base text-muted">{s.line}</p>
              <p className="mt-3 font-display text-4xl font-extrabold tracking-[-0.03em] text-espresso">{s.result}</p>
              <p className="mt-3 max-w-[44ch] text-base text-muted">{s.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <section className="bg-foam py-14 sm:py-28">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-16">
          <SectionHeading title="“Kontrol et” ne zaman çıkar?" lead="Dosya hatalı satırı tahminle doldurmaz. Satırı düzeltene kadar o vardiya haftanın toplamına girmez." />
          <dl className="divide-y divide-line-strong border-y border-line-strong">
            {CHECKS.map(([k, v]) => (
              <div key={k} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:py-5">
                <dt className="font-display text-lg font-bold text-espresso">{k}</dt>
                <dd className="text-base text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <Section>
        <SectionHeading title="Plan ile gerçek uyuşmazsa" lead="Çizelge ne olması gerektiğini yazar, ne olduğunu değil. Ertesi gün ikisini yan yana koyarsın. Örnek kurgusaldır." />
        <ol className="mt-8 sm:mt-12">
          {DAY_AFTER.map(([k, line, text]) => (
            <li key={k} className="grid gap-x-8 gap-y-1 border-t border-line-strong py-5 md:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.3fr)] md:items-baseline md:py-6">
              <span className="font-display text-h3 text-espresso">{k}</span>
              <span className="text-base font-semibold tabular-nums text-espresso">{line}</span>
              <span className="text-base text-muted">{text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-[62ch] text-base text-muted">
          Dosya yalnız planlanan süreyi toplar; para hesabı yapmaz, hukuki tavsiye değildir. Haftalık 45 saat sınırının kaynağı{" "}
          <Link href="/kaynaklar/ekip-rehberi#bulgu-1" className="font-semibold text-espresso underline underline-offset-4">ekip rehberinde</Link>.
        </p>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading
          title="Dosya ne zaman yetmez?"
          lead="Çizelge değişince herkese yeniden göndermen gerekiyorsa ya da gerçek giriş saatlerini de tutmak istiyorsan. Shiftle’de haftayı panelde kurarsın, ekip telefonundan görür. Bu dosya Shiftle’ye yüklenmez, ayrı bir araçtır."
        />
      </Section>

      <NextUp href="/moduller/vardiya" title="Vardiya & Planlama" text="aynı işi panelde yapmak" />

      <CtaBand />
    </main>
  );
}
