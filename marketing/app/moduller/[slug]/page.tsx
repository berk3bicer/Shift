import ModuleOpening from "@/components/openings/ModuleOpening";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MODULE_PAGES, getModule, phaseLabel, type ModulePage } from "@/lib/modules";
import { Container, Section, SectionHeading } from "@/components/ui";
import Scene from "@/components/openings/Scene";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import {
  AnnouncementsScreen, BreakCard, ClockHistory, DayClose, OfflineClock, PhoneFrame, PublishCheck, StaffShiftScreen,
  DocumentsScreen, HygieneScreen, LeaveScreen, PanelFrame, PayrollScreen, PoolScreen, PulseScreen, ReportsScreen, ScheduleScreen, TimeclockScreen,
  TimesheetScreen, TrainingScreen,
  type NavLabel,
} from "@/components/product";
import ModuleIcon from "@/components/ModuleIcon";
import Moments from "@/components/openings/Moments";
import { Card } from "@/components/product/parts";
import { pageMeta } from "@/lib/seo";
import RestRule from "@/components/visuals/RestRule";
import TaskFlow from "@/components/visuals/TaskFlow";
import ClockFlow from "@/components/visuals/ClockFlow";
import PoolFlow from "@/components/visuals/PoolFlow";
import HairlineFigure from "@/components/visuals/HairlineFigure";

// Modül detay sayfaları — ortak şablon: modüle özel renkli açılış, ürün görseli (foam masa),
// özellikler (tek çerçeve), nasıl çalışır (numaralı adımlar), Türkiye farkı, diğer modüller.
// İçerik lib/modules.ts'te; tüm slug'lar SSG ile statik prerender edilir.

export function generateStaticParams() {
  return MODULE_PAGES.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) return { alternates: { canonical: null }, openGraph: null, twitter: null };
  return pageMeta({ ...mod.seo, path: `/moduller/${mod.slug}` });
}

/** Foam masadaki panel ekranı; içindeki parçalar ekrana gelince sırayla yerine oturur. */
function Desk({ active, children }: { active: NavLabel; children: ReactNode }) {
  return (
    <div data-play className="rounded-3xl bg-foam p-2 pb-3 sm:p-6">
      <PanelFrame active={active}>{children}</PanelFrame>
      <p className="mt-3 text-sm text-muted max-sm:px-2">Paneldeki ekran, örnek veriyle.</p>
    </div>
  );
}

/** Her modülün kendi görseli ve denemesi. Yayında olmayan modülde arayüz yok: çizgi figür. */
function Visual({ visual }: { visual: ModulePage["visual"] }) {
  switch (visual) {
    case "shiftgrid":
      return (
        <div className="space-y-4">
          <Desk active="Çizelge"><ScheduleScreen /></Desk>
          <Moments
            items={[
              { title: "Yayınlamadan önce bir bak", text: "Boş kalan vardiya, izinli kişi, aşılan sınır: hepsi tek pencerede. Kararı yine sen verirsin.", piece: <PublishCheck /> },
              { title: "Ekip vardiyasını açıp bakar", text: "Kiminle hangi saatlerde birlikte, o gün ona hangi iş düşüyor: dokununca görür.", piece: <PhoneFrame><StaffShiftScreen /></PhoneFrame> },
            ]}
          />
          <RestRule />
        </div>
      );
    case "kanban":
      return (
        <div className="space-y-4">
          <TaskFlow />
          <Moments
            items={[
              { title: "Günü tek ekrandan kapat", text: "Çıkış yapmayan, bitmeyen iş, yarının çizelgesi: hepsine bakıp kapatırsın. Açık kalan iş kapatmanı engellemez.", piece: <DayClose /> },
              { title: "Duyuruyu kimin okuduğunu gör", text: "Bütün şubeye ya da yalnız yarın çalışanlara yaz. Okumayanın adı en üstte durur.", piece: <Card className="p-3 sm:p-4"><AnnouncementsScreen /></Card> },
            ]}
          />
        </div>
      );
    case "timeclock":
      return (
        <div className="space-y-4">
          <ClockFlow />
          <Desk active="Puantaj"><TimeclockScreen requests /></Desk>
          <Moments
            items={[
              { title: "Mola da kayda geçer", text: "Molaya çıkarken aynı kodu okutur, kalan süresini görür. Mola tutmak istemezsen kapatırsın.", piece: <BreakCard /> },
              { title: "İnternet kesilse de olur", text: "Saat telefonda bekler, bağlantı gelince gider. Bu kayıtlar her zaman onayına düşer.", piece: <OfflineClock /> },
              { title: "Saati kim değiştirdi, yazar", text: "Her düzeltmenin eski ve yeni saati, kimin yaptığı ve nedeni kaydın altında kalır.", piece: <ClockHistory /> },
            ]}
          />
        </div>
      );
    case "monthend":
      return (
        <div className="space-y-4">
          <Desk active="Bordro"><PayrollScreen /></Desk>
          <Desk active="Puantaj Cetveli"><TimesheetScreen /></Desk>
        </div>
      );
    case "leave":
      return <Desk active="İzinler"><LeaveScreen /></Desk>;
    case "pool":
      return (
        <div className="space-y-4">
          <PoolFlow />
          <Desk active="Çizelge"><PoolScreen /></Desk>
        </div>
      );
    case "hygiene":
      return <Desk active="Hijyen Defteri"><HygieneScreen /></Desk>;
    case "training":
      return <Desk active="Eğitim ve Beceri"><TrainingScreen /></Desk>;
    case "documents":
      return <Desk active="Belgeler"><DocumentsScreen /></Desk>;
    case "pulse":
      return <Desk active="Nabız ve Takdir"><PulseScreen /></Desk>;
    case "reports":
      return <Desk active="Raporlar"><ReportsScreen /></Desk>;
    default:
      return (
        <div className="rounded-3xl bg-foam px-3 py-8">
          <HairlineFigure name="raf" />
        </div>
      );
  }
}

const CLOSING: Record<string, string> = {
  vardiya: "Gelecek haftayı şimdi kur.",
  gorev: "Yarının açılış listesini bugün yaz.",
  "giris-cikis": "Bu ayın mesaisini elle sayma.",
  "ay-sonu": "Bu ayı dört adımda kapat.",
  izin: "Kalan izinleri bir kez yaz, bir daha sayma.",
  "vardiya-havuzu": "Bir sonraki “gelemiyorum”a hazır ol.",
  "stok-tedarik": "Bugün açık olan modüllere bak.",
  hijyen: "Yarın sabahın ölçümünü telefondan yazdır.",
  "egitim-beceri": "İlk iş kartını bugün yaz.",
  "belge-takibi": "Eksik belgeleri bu hafta kapat.",
  "nabiz-takdir": "Bu akşamın vardiyasını sor.",
  raporlar: "Bu ayın saatlerini tabloya dökme.",
};

export default async function ModuleDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) notFound();

  const others = MODULE_PAGES.filter((m) => m.slug !== mod.slug);
  // "Sıradaki" yalnız bugün açık olan modüllere götürür.
  const open = MODULE_PAGES.filter((m) => !m.phase);
  const upNext = open[(open.indexOf(mod) + 1) % open.length];

  return (
    <main>
      <ModuleOpening mod={mod} />

      <Scene {...mod.story} soon={!!mod.phase} />

      <Section className="pt-0 sm:pt-0" bleed>
        <Container>
          <Visual visual={mod.visual} />
        </Container>
      </Section>

      <Section>
        <SectionHeading title={mod.phase ? "Neler geliyor?" : "Neler var?"} />
        <ul className="mt-8 grid sm:mt-12 sm:grid-cols-2 sm:gap-x-10 sm:gap-y-4 lg:grid-cols-3 lg:gap-x-14">
          {mod.features.map((f) => (
            <li
              key={f.title}
              data-rise
              className="border-t border-line-strong py-5 sm:pb-8 sm:pt-6"
            >
              <h3 className="font-display text-h3 text-espresso">{f.title}</h3>
              <p className="mt-2 max-w-[62ch] text-base text-muted">{f.desc}</p>
              {f.tag === "TR" && <p className="mt-3 text-sm font-medium text-espresso">Türkiye&apos;ye özel</p>}
              {(f.tag === "Faz 2" || f.tag === "Faz 3") && (
                <p className="mt-3 text-sm font-medium text-muted">{phaseLabel(f.tag)}</p>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title={mod.phase ? "Planlanan akış" : mod.how.length === 4 ? "Dört adımda" : "Üç adımda"} />
        <ol className="mt-8 sm:mt-10">
          {mod.how.map((s, i) => (
            <li
              key={s.title}
              className={`mb-2 sm:mb-4 md:sticky grid grid-cols-[2.75rem_1fr] gap-3 rounded-[2rem] p-6 sm:grid-cols-[9rem_1fr] sm:items-center sm:p-10 ${["bg-foam-2 text-espresso", "bg-crema text-espresso", "bg-night text-milk"][i % 3]}`}
              style={{ top: `${6 + i * 1.25}rem` }}
            >
              <span className="font-display text-6xl font-extrabold leading-[0.85] sm:text-8xl sm:leading-none tracking-tight">{i + 1}</span>
              <span>
                <h3 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-bold leading-tight">{s.title}</h3>
                <p className="mt-2 max-w-[56ch] text-lead">{s.desc}</p>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      {mod.tr && (
        <section className="bg-foam py-12 sm:py-28">
          <Container>
            <div className="max-w-[44rem] border-l-2 border-espresso pl-6 sm:pl-8">
              <h2 className="font-display text-h2 text-espresso">{mod.tr.title}</h2>
              <p className="mt-5 max-w-[62ch] text-lead text-muted">{mod.tr.body}</p>
            </div>
          </Container>
        </section>
      )}

      <Section className="pb-0 sm:pb-0">
        <SectionHeading title="Merak edersen" />
        <ul className="mt-6 divide-y divide-line-strong border-y border-line-strong sm:mt-8">
          {mod.next.map((n) => (
            <li key={n.href} className="grid items-center gap-x-8 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:py-5">
              <span className="font-display text-h3 text-espresso">{n.q}</span>
              <Link href={n.href} className="inline-flex min-h-11 items-center text-base font-semibold text-espresso underline underline-offset-4">
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <SectionHeading title="Diğer modüller" />
        <ul className="mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3 lg:grid-cols-3">
          {others.map((m) => (
            <li key={m.slug}>
              <Link href={`/moduller/${m.slug}`} className="card-tap flex h-full min-h-14 items-center gap-2.5 rounded-2xl p-3 sm:items-start sm:gap-3 sm:p-4">
                <ModuleIcon name={m.icon} className="size-5 shrink-0 text-espresso sm:mt-1" />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-base font-bold leading-tight text-espresso sm:text-lg sm:leading-normal">{m.name}</span>
                  <span className="mt-0.5 hidden text-sm text-muted sm:block">{m.short}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" className="card-arrow mt-1.5 hidden shrink-0 text-espresso sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <NextUp href={`/moduller/${upNext.slug}`} title={upNext.name} text={mod.phase ? "bugün açık olan modül" : "bir sonraki modül"} />

      <CtaBand title={CLOSING[mod.slug]} planned={!!mod.phase} />
    </main>
  );
}
