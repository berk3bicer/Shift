import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { Banknote, Check, ChevronLeft, ChevronRight, Hourglass, QrCode, RotateCwSquare, WifiOff } from "lucide-react";
import { DAYS, INITIAL, TODAY, clock, type Shift } from "../planner";
import { POSITIONS, Card, at, toneStyle, type Position } from "./parts";
import BigClock from "./BigClock";
import Hand from "./Hand";
import { QrArt } from "./Qr";
import { StaffShell } from "./StaffTodayScreen";

const ME = "Elif Şahin";
const mini = "inline-flex h-7 items-center rounded-md border border-[#d6cec3] bg-white px-2 text-[11px] font-medium";

/** "Vardiyalar" sekmesinin başı (web ShiftsHeader): kendi vardiyaların ve ekibin çizelgesi. */
function ShiftsShell({ view, children }: { view: "Benim" | "Ekip"; children: ReactNode }) {
  return (
    <StaffShell tab="Vardiyalar" title="Vardiyalar" actions={<span className="flex gap-1.5"><span className={mini}>Takas</span><span className={mini}>Havuz</span></span>}>
      <div className="grid grid-cols-2 rounded-lg bg-[#1c1713]/[0.05] p-0.5 text-center text-[11.5px] font-medium leading-7">
        {["Benim", "Ekip"].map((v) => (
          <span key={v} className={v === view ? "rounded-md bg-white shadow-[var(--shadow-chip)]" : "text-muted"}>{v}</span>
        ))}
      </div>
      {children}
    </StaffShell>
  );
}

const place = (s: Shift, from: number, to: number) => ({ at: ((s.from - from) / (to - from)) * 100, size: ((s.to - s.from) / (to - from)) * 100 });

/** Benim (web MyWeekCard): yan yana yedi gün, vardiya saatine göre yerinde, geçen günler soluk. */
export function StaffWeekScreen() {
  const mine = INITIAL.filter((s) => s.who === ME);
  return (
    <ShiftsShell view="Benim">
      <Card className="px-1.5 pb-2.5 pt-2.5">
        <p className="flex items-baseline justify-between px-1.5 text-[13px] font-semibold">
          Bu hafta <span className="text-[11px] font-normal tabular-nums text-muted">7–13 Ara</span>
        </p>
        <div className="mt-2 grid grid-cols-7 gap-[3px] text-center">
          {DAYS.map((d, i) => {
            const s = mine.find((x) => x.day === i);
            const spot = s && place(s, 7, 19);
            return (
              <span key={d.n}>
                <span className={clsx("block text-[10.5px]", i === TODAY ? "font-semibold" : "text-muted")}>{d.short}</span>
                <span className={clsx("mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums", i === TODAY && "bg-[#2e1e16] text-[#fbf4ea]")}>{d.n}</span>
                <span className="relative mt-1.5 block h-[190px] rounded-md bg-[#f5f2ee]">
                  {s && spot && (
                    <span
                      style={{ ...toneStyle(s.pos), top: `${spot.at}%`, height: `${spot.size}%` }}
                      className={clsx("absolute inset-x-0 flex flex-col justify-between rounded-md py-1 text-[10.5px] font-semibold leading-none tracking-[-0.03em] tabular-nums", i < TODAY ? "bg-tone-soft text-tone-ink" : "bg-tone text-white")}
                    >
                      <span>{clock(s.from)}</span>
                      <span>{clock(s.to)}</span>
                    </span>
                  )}
                </span>
              </span>
            );
          })}
        </div>
        <p className="mt-2.5 flex items-center gap-1.5 px-1.5 text-[11px]"><span className="size-1.5 rounded-full bg-tone" style={toneStyle("Satış")} /> Satış</p>
      </Card>
      <Card className="px-3 py-2.5">
        <p className="flex items-baseline justify-between text-[13px] font-semibold">
          Gelecek hafta <span className="text-[11px] font-normal tabular-nums text-muted">14–20 Ara</span>
        </p>
        <p className="mt-1 text-[11px] text-muted">Henüz yayınlanan vardiyan yok.</p>
      </Card>
    </ShiftsShell>
  );
}

/** Ekip (web TeamSchedule, DayAgenda): yayınlanan çizelge, salt okunur. Her vardiya saatine göre yerinde. Örnek saat 11:00. */
export function StaffTeamScreen() {
  const [from, to, now] = [7, 23, 11];
  const pct = (h: number) => `${((h - from) / (to - from)) * 100}%`;
  const jobsOf = (day: number) => POSITIONS.filter((p) => INITIAL.some((s) => s.day === day && s.pos === p && s.who));
  return (
    <ShiftsShell view="Ekip">
      <div className="flex items-center gap-1 text-[14px] font-semibold tabular-nums">
        <ChevronLeft className="size-4 text-muted" /> 7–13 Ara <ChevronRight className="size-4 text-muted" />
      </div>
      <Card className="flex items-center gap-2.5 px-2.5 py-1">
        <RotateCwSquare className="size-4 shrink-0 text-muted" />
        <span className="flex-1 text-[11.5px] font-medium leading-tight">Haftanın tamamını gör<span className="block text-[10.5px] font-normal text-muted">Telefonu yan çevirince de açılır</span></span>
        <ChevronRight className="size-3.5 text-muted" />
      </Card>
      <div className="-mx-3.5 border-t border-line bg-white">
        <div className="grid grid-cols-7 px-2 pt-1 text-center">
          {DAYS.map((d, i) => (
            <span key={d.n} className="flex flex-col items-center gap-0.5">
              <span className={clsx("text-[10.5px]", i === TODAY ? "font-semibold" : "text-muted")}>{d.short}</span>
              <span className={clsx("flex size-6 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums", i === TODAY && "bg-[#2e1e16] text-[#fbf4ea]")}>{d.n}</span>
              <span className="flex h-1.5 gap-[2px]">{jobsOf(i).slice(0, 4).map((p) => <span key={p} className="size-1 rounded-full bg-tone" style={toneStyle(p)} />)}</span>
            </span>
          ))}
        </div>
        <div className="relative mx-3.5 h-5 border-line text-[10px] leading-4 tabular-nums text-muted">
          {[8, 16, 20].map((h) => <span key={h} style={{ left: pct(h) }} className="absolute top-0.5 -translate-x-1/2">{clock(h)}</span>)}
          <span style={{ left: pct(now) }} className="absolute top-0.5 -translate-x-1/2 rounded bg-[#1c1713] px-1 font-medium text-white">{clock(now)}</span>
        </div>
        <div className="border-t border-line">
          <div className="relative mx-3.5 pb-4">
            {[8, 12, 16, 20].map((h) => <span key={h} style={{ left: pct(h) }} className="absolute inset-y-0 w-px bg-line/70" />)}
            <span style={{ left: pct(now) }} className="absolute inset-y-0 w-px bg-[#1c1713]" />
            {POSITIONS.map((pos) => <Job key={pos} pos={pos} from={from} to={to} />)}
          </div>
        </div>
      </div>
    </ShiftsShell>
  );
}

function Job({ pos, from, to }: { pos: Position; from: number; to: number }) {
  const list = INITIAL.filter((s) => s.day === TODAY && s.who && s.pos === pos).sort((a, b) => a.from - b.from);
  if (list.length === 0) return null;
  return (
    <div style={toneStyle(pos)} className="relative pt-1.5">
      <p className="pb-[3px] text-[11px] font-semibold leading-none text-tone-ink"><span className="bg-white pr-1.5">{pos}</span></p>
      <div className="space-y-1">
        {list.map((s) => {
          const { at, size } = place(s, from, to);
          return (
            <span
              key={s.id}
              style={{ marginLeft: `${at}%`, width: `${size}%` } as CSSProperties}
              className={clsx("block rounded-md bg-tone px-2 py-[3px] text-[10.5px] leading-[13px] tabular-nums", pos === "Depo" ? "text-[#1c1713]" : "text-white", s.who === ME && "outline-[1.5px] outline-offset-[1.5px] outline-[#1c1713]")}
            >
              <span className="block text-[11px] font-semibold">{s.who === ME ? "Sen" : s.who}</span>
              {clock(s.from)}–{clock(s.to)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

const SLIP = [["Brüt", "₺11.100"], ["Avans, 5 Ara", "−₺3.000"]];

/** Saatlerim (web today/hours): biten ayın onay sorusu, bu ayın hesabı ve avans isteği. */
export function StaffHoursScreen() {
  const btn = "flex h-9 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium";
  return (
    <StaffShell tab="" title="Saatlerim">
      <Card className="p-3">
        <p className="text-[13px] font-semibold">Kasım saatlerin doğru mu?</p>
        <p className="mt-0.5 text-[20px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">184 sa</p>
        <p className="text-[11px] font-medium underline decoration-line-strong underline-offset-4">Gün gün dökümünü aç</p>
        <span className={clsx(btn, "mt-2.5 bg-ok text-white")}>Doğru, onaylıyorum</span>
        <span className={clsx(btn, "mt-1.5 border border-[#d6cec3] bg-white")}>Yanlışlık var</span>
      </Card>
      <Card className="px-3 py-2.5">
        <p className="text-[11px] text-muted">Aralık toplamı</p>
        <p className="whitespace-nowrap text-[17px] font-semibold leading-tight tabular-nums">55 sa 30 dk</p>
        <dl className="mt-2 space-y-1 border-t border-line pt-2 text-[12px] tabular-nums">
          {SLIP.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
          ))}
          <div className="flex justify-between gap-2 border-t border-line pt-1 text-[13px] font-semibold"><dt>Ödenecek</dt><dd>₺8.100</dd></div>
        </dl>
      </Card>
      <span className={clsx(btn, "border border-[#d6cec3] bg-white")}><Banknote className="size-3.5" /> Avans iste</span>
      <p className="text-[10px] leading-snug text-muted">Ay kapanana kadar değişebilir. Vergi ve SGK hesaba katılmadı.</p>
    </StaffShell>
  );
}

/** Şube ekranındaki kod telefon kamerasıyla okunur, giriş kaydı açılır (web QrScan). */
export function StaffScanScreen() {
  return (
    <div className="relative h-[600px]">
      <div className="scan-view absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#2b211b] text-center text-white">
        <span className="relative p-4">
          <span className="block rounded-lg bg-[#faf8f5] p-3"><QrArt className="size-32" /></span>
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl"].map((c) => (
            <span key={c} className={clsx("absolute size-7 border-crema", c)} />
          ))}
        </span>
        <span className="max-w-44 text-[13px] leading-snug">Şube cihazındaki kodu kameranla okut</span>
      </div>
      <div className="scan-done absolute inset-0 flex items-center bg-[#faf8f5] px-4">
        <ClockedIn className="scan-tick" />
      </div>
    </div>
  );
}

/** Okutunca açılan kart: ne yapıldığı ve kayda yazılan saat. */
export function ClockedIn({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <Card className="@container w-full overflow-hidden text-center">
      <span className={clsx("flex flex-col items-center bg-[#2e1e16] text-[#fbf4ea]", compact ? "px-2 pb-3 pt-3.5" : "px-4 pb-5 pt-6")}>
        <span className={clsx("flex items-center justify-center rounded-full bg-ok text-white", compact ? "size-8" : "size-11", className)}><Check className={compact ? "size-4.5" : "size-6"} strokeWidth={2.5} /></span>
        <span className={clsx("font-semibold tracking-[-0.02em]", compact ? "mt-2 whitespace-nowrap text-[min(13px,13cqi)]" : "mt-3 text-[17px]")}>Giriş yapıldı</span>
        <BigClock time="08:00" className={compact ? "text-[min(2.5rem,26cqi)]" : "text-[3.5rem]"} />
        <span className="whitespace-nowrap text-[min(12px,11.5cqi)] text-[#cbb69f]">İyi çalışmalar.</span>
      </span>
      <span className="m-3 flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-[#d6cec3] text-[min(12px,11cqi)] font-medium text-[#1c1713]">Ana sayfa</span>
    </Card>
  );
}

/** Vardiyaya dokununca (web today/shifts/[id]): o gün kimle hangi saatlerde birlikte, hangi iş düşüyor. */
export function StaffShiftScreen() {
  const mine = INITIAL.find((s) => s.who === ME && s.day === TODAY)!;
  const span = mine.to - mine.from;
  const mates = INITIAL.filter((s) => s.day === TODAY && s.who && s.who !== ME && s.from < mine.to && s.to > mine.from).sort((a, b) => a.from - b.from);
  return (
    <StaffShell tab="Vardiyalar" title="11 Aralık Cuma">
      <div>
        <p className="text-[32px] font-semibold leading-none tracking-[-0.035em] tabular-nums">{clock(mine.from)}–{clock(mine.to)}</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px]"><span className="size-1.5 rounded-full bg-tone" style={toneStyle(mine.pos)} /> {mine.pos}, Kadıköy Şube</p>
      </div>
      <Card className="px-3 py-2.5">
        <p className="text-[13px] font-semibold">Birlikte çalışacakların</p>
        {mates.map((s, i) => {
          const start = ((Math.max(s.from, mine.from) - mine.from) / span) * 100;
          const end = ((Math.min(s.to, mine.to) - mine.from) / span) * 100;
          return (
            <span key={s.id} className="mt-2.5 block" style={toneStyle(s.pos)}>
              <span className="flex items-baseline gap-1.5">
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
                  <span className="text-[12px] font-medium">{s.who}</span>
                  <span className="text-[10.5px] text-muted">{s.pos}</span>
                </span>
                <span className="whitespace-nowrap text-[11px] tabular-nums">{clock(s.from)}–{clock(s.to)}</span>
              </span>
              <span className="relative mt-1 block h-1.5 rounded-full bg-[#e6e1da]">
                <span className="act act-grow-x absolute inset-y-0 rounded-full bg-tone" style={at(300 + i * 150, { left: `${start}%`, width: `${end - start}%` })} />
              </span>
            </span>
          );
        })}
      </Card>
      <Card className="px-3 py-2.5">
        <p className="text-[13px] font-semibold">Bugün sana düşen işler</p>
        <span className="mt-1 block divide-y divide-line">
          {["Cumartesi afişini as", "Vitrin etiketlerini yenile"].map((job) => (
            <span key={job} className="flex items-center justify-between gap-2 py-2 text-[12px]">
              {job}
              <ChevronRight className="size-3.5 shrink-0 text-muted" />
            </span>
          ))}
        </span>
      </Card>
    </StaffShell>
  );
}

/** Mola kartı (web StaffClock, BreakCountdown): kalan süre ve dönüş için kod. */
export function BreakCard() {
  return (
    <Card className="@container mx-auto w-full max-w-[22rem] overflow-hidden text-center text-[#1c1713]">
      <span className="flex flex-col items-center bg-[#2e1e16] px-4 pb-4 pt-3 text-[#fbf4ea]">
        <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
          <span className="flex items-center gap-2 font-medium"><span className="size-1.5 rounded-full bg-[#fbf4ea] ring-2 ring-crema" /> Moladasın, Yemek molası</span>
          <span className="text-[#cbb69f]">11 Aralık Cuma</span>
        </span>
        <span className="mt-4 text-[min(4rem,26cqi)] font-semibold leading-none tracking-[-0.035em] tabular-nums">24:18</span>
        <span className="mt-1 text-[12px] text-[#cbb69f]">kaldı</span>
        <span className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-white/20">
          <span className="act act-grow-x block h-full w-[60%] rounded-full bg-crema" style={at(400)} />
        </span>
        <span className="mt-2 text-[11px] tabular-nums text-[#cbb69f]">12:00&apos;da başladı, 13:00&apos;te bitiyor</span>
      </span>
      <span className="m-3 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-ok text-[12.5px] font-medium text-white">
        <QrCode className="size-3.5" /> Kodu okut
      </span>
    </Card>
  );
}

/** İnternet yokken giriş (web OfflineClockModal, OfflineClockSync): saat telefonda bekler, bağlantı gelince gider. */
export function OfflineClock() {
  const box = "flex items-center gap-2.5 px-3.5 py-3 [grid-area:1/1]";
  const btn = "relative flex h-9 items-center justify-center rounded-lg text-[12.5px] font-medium";
  return (
    <Card className="@container mx-auto w-full max-w-[22rem] overflow-hidden text-[#1c1713]">
      <span className="flex flex-col items-center bg-[#2e1e16] px-4 pb-4 pt-3 text-center text-[#fbf4ea]">
        <span className="flex items-center gap-2 text-[12px] font-medium"><WifiOff className="size-3.5 text-crema" /> İnternet yok</span>
        <BigClock time="15:58" className="text-[min(4rem,24cqi)]" />
        <span className="text-balance text-[12px] leading-snug text-[#cbb69f]">Kod okundu. Bu saat telefonda bekler.</span>
      </span>
      <span className="grid grid-cols-2 gap-2 p-3">
        <span className={clsx(btn, "bg-ok text-white")}>Giriş yap<Hand at={300} /></span>
        <span className={clsx(btn, "bg-[#2e1e16] text-[#fbf4ea]")}>Çıkış yap</span>
      </span>
      <span className="act grid border-t border-line text-[12.5px] font-semibold leading-snug" style={at(1500)}>
        <span className={clsx(box, "act act-out bg-warn-soft text-warn-ink")} style={at(3000)}>
          <Hourglass className="size-4 shrink-0" /> 15:58 girişin telefonda bekliyor
        </span>
        <span className={clsx(box, "act bg-ok-soft text-[#2e6a3f]")} style={at(3150)}>
          <Check className="size-4 shrink-0" strokeWidth={3} /> 15:58 girişin gönderildi
        </span>
      </span>
    </Card>
  );
}
