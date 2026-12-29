import { OPERATIONS_ONLY } from "@/lib/pilot";
import type { ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, ArrowUpRight, Check, Clock, Copy, Palmtree, Share2, X } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";
import { INITIAL, clock } from "@/components/planner";
import Hand from "@/components/product/Hand";
import BranchScreen from "@/components/product/BranchScreen";
import ClockRequest from "@/components/product/ClockRequest";
import { ClockedIn } from "@/components/product/StaffScreens";
import Strip from "./Strip";
import { PEOPLE, at, toneStyle } from "@/components/product/parts";
import { Face } from "@/components/product/PulseScreen";
import { PEOPLE_HOURS } from "@/components/product/ReportsScreen";
import { MarkBox, SKILLS, SKILL_ROWS } from "@/components/product/TrainingScreen";

// Ana modüllerin dışındaki işler: her karo üründen tek bir anı büyütür ve ekrana gelince bir kez oynar.
// Geniş ekranda düzensiz ızgara, dar ekranda yana kayan şerit. Örnek veri.

const paper = "rounded-2xl bg-white font-sans text-[#1c1713] shadow-frame";

function Tile({ href, title, text, tone, wide, children }: { href: string; title: string; text: string; tone: string; wide?: boolean; children: ReactNode }) {
  return (
    <li data-play className={clsx("w-[84vw] max-w-[24rem] shrink-0 snap-start lg:w-auto lg:max-w-none", wide ? "lg:col-span-4" : "lg:col-span-2")}>
      <Link href={href} className={clsx("bento group relative flex h-full min-h-[27rem] flex-col gap-7 lg:min-h-[29rem] lg:gap-8 overflow-clip rounded-[2rem] p-6 sm:p-8", wide && "lg:grid lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]", tone)}>
        <span className="flex flex-col gap-3">
          <span className="flex items-start justify-between gap-4">
            <span className="font-display text-[clamp(1.5rem,2.3vw,2rem)] font-bold leading-[1.08] tracking-[-0.025em]">{title}</span>
            <ArrowUpRight aria-hidden="true" className={clsx("mt-1 size-6 shrink-0 transition-transform duration-300 group-hover:rotate-45", wide && "lg:hidden")} />
          </span>
          <span className="max-w-[36ch] text-base">{text}</span>
          {wide && <ArrowUpRight aria-hidden="true" className="mt-auto hidden size-8 transition-transform duration-300 group-hover:rotate-45 lg:block" />}
        </span>
        <span aria-hidden="true" className="bento-piece mt-auto block">{children}</span>
      </Link>
    </li>
  );
}

// Şube cihazı kodu gösterir, telefon okur, kayıt panele düşer: üç cihaz, tek hareket.
function BranchPiece() {
  return (
    <span className="@container relative -mb-6 block h-[22rem] sm:-mb-8 sm:h-[25rem] lg:h-[26rem]">
      <BranchScreen delay={400} />
      <span className="act absolute left-[4%] top-[47cqi] block w-[46%] max-w-48 rounded-t-[1.6rem] bg-night px-1.5 pt-1.5 font-sans shadow-frame ring-1 ring-espresso-line" style={at(1300)}>
        <span className="block h-64 overflow-hidden rounded-t-[1.25rem] bg-[#faf8f5] p-2 pt-5 text-[#1c1713]"><ClockedIn compact /></span>
      </span>
      <span className={clsx(paper, "act act-left absolute right-0 top-[69cqi] block w-[46%] px-3.5 py-2.5 @min-[24rem]:top-[74cqi]")} style={at(2100)}>
        <span className="block text-[14px] font-semibold leading-tight">Elif Şahin</span>
        <span className="mt-0.5 block text-[13px] tabular-nums text-muted">Giriş 08:00</span>
        <span className="block text-[13px] text-muted">Şube ekranı</span>
      </span>
    </span>
  );
}

// Yöneticinin gördüğü istek. Telefonda karo uzun: personelin seçtiği neden de görünür.
function ClockPiece() {
  return (
    <>
      <span className="mb-4 block lg:hidden">
        <span className="block text-[14px] font-medium">Personel nedenini seçer</span>
        <span className="mt-2.5 flex flex-wrap gap-2 text-[14px] font-medium">
          {["Ekran kapalı", "Kod okunmuyor", "Kameram açılmıyor"].map((r, i) => (
            <span key={r} className={clsx("rounded-xl px-3 py-2", i === 2 ? "bg-crema text-espresso" : "border border-espresso-line")}>{r}</span>
          ))}
        </span>
      </span>
      <span className={clsx(paper, "block p-4")}><ClockRequest delay={400} /></span>
    </>
  );
}

const PEOPLE_LIST = Object.keys(PEOPLE);
const AWAY = "Ece Demirtaş"; // sonraki hafta izinli: vardiyaları açık kalır

function MiniWeek({ next }: { next?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block text-[13px] font-semibold tabular-nums">{next ? "14–20 Aralık" : "7–13 Aralık"}</span>
      <span className="mt-2 block space-y-1">
        {PEOPLE_LIST.map((n) => (
          <span key={n} className="grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((day) => {
              const s = INITIAL.find((x) => x.who === n && x.day === day);
              const open = next && n === AWAY;
              return (
                <span key={day} className="relative h-5 rounded-[5px] bg-[#f5f2ee] sm:h-6">
                  {s && (
                    <span
                      style={{ ...toneStyle(s.pos), ...(next && at(1500 + day * 110)) }}
                      className={clsx("absolute inset-0 rounded-[5px]", open ? "bg-white inset-ring-2 inset-ring-(--tone)" : "bg-tone", next && "act act-pop")}
                    />
                  )}
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </span>
  );
}

function CopyPiece() {
  return (
    <span className={clsx(paper, "block p-4 sm:p-5")}>
      <span className="flex justify-end">
        <span className="relative inline-flex h-9 items-center gap-2 rounded-lg bg-[#2e1e16] px-3.5 text-[13px] font-medium text-[#fbf4ea]">
          <Copy className="size-3.5" /> Sonraki haftaya aktar
          <Hand at={250} />
        </span>
      </span>
      <span className="mt-4 grid grid-cols-2 gap-4 sm:gap-6">
        <MiniWeek />
        <MiniWeek next />
      </span>
      <span className="act mt-4 flex items-center gap-2 rounded-lg bg-crema-soft px-3 py-2.5 text-[13px] font-medium text-crema-ink" style={at(2700)}>
        <Palmtree className="size-4 shrink-0" /> Ece izinli, beş vardiyası açık kaldı
      </span>
    </span>
  );
}

function SheetPiece() {
  return (
    <span className="relative -mb-24 block h-80">
      <span className="act act-sheet absolute left-0 top-0 block w-[30rem] rounded-sm bg-white p-4 font-sans text-[#1c1713] shadow-frame">
        <span className="flex items-baseline justify-between text-[14px] font-semibold">
          Haftalık çizelge <span className="text-[12px] font-normal text-muted">7–13 Aralık</span>
        </span>
        {Object.keys(PEOPLE).map((n) => (
          <span key={n} className="mt-1 grid grid-cols-[5.5rem_repeat(7,1fr)] items-center gap-1 text-[10px] leading-[12px]">
            <span className="text-[11px] font-medium">{n}</span>
            {[0, 1, 2, 3, 4, 5, 6].map((day) => {
              const s = INITIAL.find((x) => x.who === n && x.day === day);
              return (
                <span key={day} style={s && toneStyle(s.pos)} className={clsx("h-[29px] rounded px-1.5 py-[2.5px] tabular-nums", s ? "bg-tone" : "bg-[#f5f2ee]", s?.pos === "Depo" ? "text-[#1c1713]" : "text-white")}>
                  {s && <>{clock(s.from)}<br />{clock(s.to)}</>}
                </span>
              );
            })}
          </span>
        ))}
      </span>
      <span className="act act-pop absolute right-0 top-40 flex items-center gap-2 rounded-full bg-night px-4 py-2.5 text-sm font-semibold text-milk shadow-frame" style={at(900)}>
        <Share2 className="size-4 text-crema" /> Gruba gönderildi
      </span>
    </span>
  );
}

function SkillPiece() {
  // Dar karoda son iş gizlenir: başlıklar birbirine girmesin.
  const cols = [0, 1, 3];
  const grid = "grid grid-cols-[2.5rem_repeat(2,minmax(0,1fr))] gap-2 @min-[15rem]:grid-cols-[3.25rem_repeat(3,minmax(0,1fr))]";
  const last = (k: number) => (k === 2 ? "hidden @min-[15rem]:block" : undefined);
  return (
    <span className={clsx(paper, "@container block p-4")}>
      <span className={clsx(grid, "items-end text-center text-[12px] font-semibold leading-tight")}>
        <span />
        {cols.map((c, k) => <span key={c} className={last(k)}>{SKILLS[c]}</span>)}
      </span>
      {SKILL_ROWS.filter(([n]) => n !== "Selin Arslan").map(([n, marks], r) => (
        <span key={n} className={clsx(grid, "mt-2 items-center text-[14px] font-medium")}>
          {n.split(" ")[0]}
          {cols.map((c, k) => (
            <span key={c} className={last(k) ?? "block"}>
              <MarkBox mark={marks[c]} delay={marks[c] === "ready" ? 1500 : 200 + (r + k) * 130} className="h-12" />
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

function HoursPiece() {
  return (
    <span className={clsx(paper, "block px-5 py-4")}>
      {["Elif Şahin", "Deniz Koç", "Mert Aydın", "Emre Doğan", "Selin Arslan", "Hakan Yıldız"].map((n, i) => {
        const [h, over] = PEOPLE_HOURS[n];
        return (
          <span key={n} style={toneStyle(PEOPLE[n])} className="grid grid-cols-[5.25rem_minmax(0,1fr)_3.5rem] items-center gap-3 py-2 text-[14px] font-medium">
            {n}
            <span className="flex h-7">
              <span className="act act-grow-x flex h-full gap-0.5" style={at(200 + i * 100, { width: `${h / 1.9}%` })}>
                <span className={clsx("h-full flex-1 bg-tone", !over && "rounded-r-md")} />
                {over > 0 && <span className="h-full rounded-r-md bg-[#2e1e16]" style={{ width: `${(over / h) * 100}%` }} />}
              </span>
            </span>
            <span className="act text-right font-semibold tabular-nums" style={at(600 + i * 100)}>{h} sa</span>
          </span>
        );
      })}
      <span className="mt-2 flex items-center gap-2 border-t border-line pt-3 text-[13px] text-muted">
        <span className="size-3 rounded-[3px] bg-[#2e1e16]" /> Haftada 45 saati geçen süre
      </span>
    </span>
  );
}

function DocumentPiece() {
  const rows = [
    { n: "Elif Şahin", d: "İSG eğitimi", s: "Var", look: "bg-ok-soft text-[#2e6a3f]", icon: Check },
    { n: "Deniz Koç", d: "İSG eğitimi", s: "30 gün kaldı", look: "bg-warn-soft text-warn-ink", icon: Clock },
    { n: "Mert Aydın", d: "Hijyen eğitimi", s: "Eksik", look: "bg-[#fcebe8] text-[#a12e23]", icon: X },
  ];
  return (
    <span className={clsx(paper, "block divide-y divide-line")}>
      {rows.map((r, i) => (
        <span key={r.n} className="flex items-center gap-3 px-4 py-4">
          <span className="flex-1 text-[14px] leading-tight">
            <span className="block font-medium">{r.n}</span>
            <span className="text-[13px] text-muted">{r.d}</span>
          </span>
          <span className={clsx("act act-pop flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold", r.look)} style={at(300 + i * 350)}>
            <r.icon className="size-3.5" strokeWidth={3} /> {r.s}
          </span>
        </span>
      ))}
    </span>
  );
}

function HygienePiece() {
  const big = "whitespace-nowrap font-display text-[clamp(4.5rem,8vw,6.5rem)] font-extrabold leading-none tracking-[-0.05em] tabular-nums [grid-area:1/1]";
  return (
    <span className="block">
      <span className="text-base font-semibold">Soğuk dolap</span>
      <span className="mt-1 grid">
        <span className={clsx(big, "act act-out text-crema")} style={at(1500)}>9 °C</span>
        <span className={clsx(big, "act")} style={at(1700)}>4,2 °C</span>
      </span>
      <span className="mt-6 block space-y-2 text-[15px]">
        <span className="act block rounded-2xl bg-espresso-2 px-4 py-3" style={at(300)}><strong className="font-semibold tabular-nums">07:08</strong> Sınır dışı, yöneticiye haber gitti</span>
        <span className="act block rounded-2xl bg-espresso-2 px-4 py-3" style={at(1000)}><strong className="font-semibold tabular-nums">07:40</strong> Kapı aralıktı, kapattım. Yeniden ölçtüm.</span>
      </span>
    </span>
  );
}

function PulsePiece() {
  return (
    <span className="block">
      <span className={clsx(paper, "block p-4")}>
        <span className="block text-[15px] font-semibold">Vardiyan nasıl geçti?</span>
        <span className="mt-3 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <span key={s} className="relative flex aspect-square items-center justify-center rounded-xl bg-[#f5f2ee]">
              {s === 2 && <span className="act act-pop absolute inset-0 rounded-xl bg-crema-soft ring-2 ring-crema" style={at(700)} />}
              <Face score={s} className="relative size-7" />
            </span>
          ))}
        </span>
      </span>
      <span className="act mt-3 block rounded-2xl rounded-tr-sm bg-night px-4 py-3.5 text-[15px] text-milk" style={at(1500)}>
        <strong className="font-semibold">Zeynep teşekkür etti.</strong> O kalabalığı iki kişi çevirdiniz, eline sağlık.
      </span>
    </span>
  );
}

// web DecideAdvanceModal: tutar, not, taksit; onaylayınca her ay kendi payını alır.
function AdvancePiece() {
  return (
    <span className="block">
      <span className={clsx(paper, "block p-4")}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-semibold">Mert Aydın</span>
          <span className="text-[1.375rem] font-semibold tabular-nums">₺4.000</span>
        </span>
        <span className="mt-1 block w-fit rounded-lg rounded-tl-sm bg-[#f5f2ee] px-2.5 py-1 text-[13px]">Kira</span>
        <span className="mt-3 grid grid-cols-2 gap-1.5 text-center text-[13px] font-medium">
          <span className="rounded-lg border border-[#d6cec3] py-2">Tek seferde</span>
          <span className="relative rounded-lg border border-[#d6cec3] py-2">
            <span className="act act-pop absolute -inset-px flex items-center justify-center rounded-lg bg-crema-soft text-crema-ink ring-2 ring-crema" style={at(500)}>2 taksit</span>
            2 taksit
          </span>
        </span>
        <span className="relative mt-3 flex h-10 items-center justify-center rounded-lg bg-[#2e1e16] text-[13px] font-medium text-[#fbf4ea]">
          Onayla<Hand at={700} />
        </span>
      </span>
      <span className="mt-3 block space-y-2 text-[15px] font-semibold">
        {["Aralık", "Ocak"].map((m, i) => (
          <span key={m} className="act flex justify-between rounded-2xl bg-white px-4 py-3 text-[#1c1713]" style={at(2000 + i * 350)}>
            {m} <span className="tabular-nums">−₺2.000</span>
          </span>
        ))}
      </span>
    </span>
  );
}

// web ApproveLeaveModal: düşecek gün, kalan gün, aynı tarihlerde izinli olan.
function LeavePiece() {
  return (
    <span className={clsx(paper, "@container block p-4 sm:p-5")}>
      <span className="block text-[15px] font-semibold">Ece Demirtaş</span>
      <span className="block text-[13px] text-muted">Yıllık izin, 14–20 Aralık</span>
      <span className="mt-3 grid grid-cols-7 gap-1 text-center text-[13px] font-medium">
        {["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((d, i) => (
          <span key={d} className="block">
            <span className="block text-muted">{d}</span>
            <span className={clsx("relative mt-1 flex h-9 items-center justify-center rounded-lg tabular-nums", i === 6 ? "border border-dashed border-[#d6cec3] text-muted" : "bg-[#f5f2ee]")}>
              {i < 6 && <span className="act act-pop absolute inset-0 rounded-lg bg-crema" style={at(300 + i * 130)} />}
              <span className="relative">{14 + i}</span>
            </span>
          </span>
        ))}
      </span>
      <span className="mt-1 block text-right text-[13px] text-muted">Pazar sayılmaz</span>
      <span className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-3">
        <span className="text-[13px] text-muted">Kalan izin</span>
        <span className="text-[1.375rem] font-semibold tabular-nums">14 gün<ArrowRight className="mx-1.5 inline size-5 text-muted" /><span className="act act-pop inline-block" style={at(1300)}>8 gün</span></span>
        <span className="text-[13px] text-muted">6 gün düşer</span>
      </span>
      <span className="mt-2 flex items-center gap-2 rounded-lg bg-crema-soft px-3 py-2 text-[13px] font-medium text-crema-ink">
        <Palmtree className="size-4 shrink-0" /> Aynı günlerde: Hakan Yıldız, 18 Ara
      </span>
      <span className="mt-3 grid">
        <span className="act act-out relative flex h-10 items-center justify-center rounded-lg bg-ok text-[13px] font-medium text-white [grid-area:1/1]" style={at(2900)}>
          Onayla<Hand at={1800} />
        </span>
        <span className="act flex h-10 items-center justify-center gap-1.5 rounded-lg bg-ok-soft text-[13px] font-medium text-[#2e6a3f] [grid-area:1/1]" style={at(3000)}>
          <Check className="size-3.5" strokeWidth={3} /> Onaylandı
        </span>
      </span>
    </span>
  );
}

export default function DetailBoard() {
  return (
    <section id="kucuk-isler" className="overflow-x-clip pb-14 pt-8 sm:pb-28 sm:pt-10">
      <Container>
        <SectionHeading title="Aklında tuttuğun işler de burada" lead={`${OPERATIONS_ONLY ? "Dolap kaç derece, yeni gelen neyi öğrendi, o hafta kim izinde:" : "Dolap kaç derece, kimin belgesi eksik, yeni gelen neyi öğrendi:"} hepsinin kendi ekranı var. Görüntülerdeki veriler örnek.`} />
        <Strip count={OPERATIONS_ONLY ? 9 : 11} label="Küçük işler" className="strip relative -mx-5 mt-8 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:mt-12 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:p-0">
          <Tile wide href="/moduller/giris-cikis" tone="bg-crema text-espresso" title="Şube cihazından QR ile giriş" text="Elindeki bilgisayar ya da tablet yeter, özel donanım gerekmez. Kod 10 saniyede bir yenilenir."><BranchPiece /></Tile>
          <Tile href="/moduller/giris-cikis" tone="stage bg-night text-milk" title="Kod okunmazsa iş durmaz" text="Girişi o anki saatle yazılır, sana onaya düşer."><ClockPiece /></Tile>
          <Tile href="/moduller/egitim-beceri" tone="bg-foam-2 text-espresso" title="Kim neyi yapabiliyor?" text="Yeni gelen karttan öğrenir, gösterince onaylanır."><SkillPiece /></Tile>
          <Tile wide href="/moduller/raporlar" tone="stage bg-terra text-milk" title="Ayın saatleri kendiliğinden toplanır" text="Kim kaç saat çalıştı, fazla mesai kimde birikti: giriş kayıtlarından gelir, tablo tutmazsın."><HoursPiece /></Tile>
          <Tile wide href="/moduller/vardiya" tone="stage bg-night text-milk" title="Her hafta sıfırdan başlama" text="Bu haftayı sonrakine aktar. İzinde olanın vardiyası açık kalır, yalnız orayı doldurursun."><CopyPiece /></Tile>
          <Tile href="/moduller/vardiya" tone="bg-crema text-espresso" title="Haftayı as ya da gruba at" text="Tek düğmeyle yazdır, görsel olarak paylaş."><SheetPiece /></Tile>
          {!OPERATIONS_ONLY && <Tile href="/moduller/ay-sonu" tone="bg-foam-2 text-espresso" title="Avans isteği telefondan gelsin" text="Taksite böl, her parça kendi ayından düşsün."><AdvancePiece /></Tile>}
          <Tile wide href="/moduller/izin" tone="stage bg-terra text-milk" title="Kaç günü kaldı, sormadan gör" text="Kaç gün düşecek, geriye ne kalacak, o hafta başka kim yok: karar verirken hepsi önünde."><LeavePiece /></Tile>
          <Tile href="/moduller/nabiz-takdir" tone="bg-crema text-espresso" title="Zor günü duy, teşekkür et" text="Çıkışta tek soru, sana kısa bir cevap."><PulsePiece /></Tile>
          {!OPERATIONS_ONLY && <Tile href="/moduller/belge-takibi" tone="bg-foam-2 text-espresso" title="Eksik belge gözünden kaçmaz" text="Süresi dolmadan bir ay önce haberin olur."><DocumentPiece /></Tile>}
          <Tile href="/moduller/hijyen" tone="stage bg-night text-milk" title="Dolap ısınırsa haberin olur" text="Ne ölçüldü, ne yapıldı, kayıtta kalır."><HygienePiece /></Tile>
        </Strip>
      </Container>
    </section>
  );
}
