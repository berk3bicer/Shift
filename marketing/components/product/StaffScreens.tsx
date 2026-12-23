import clsx from "clsx";
import { ChevronDown, CircleCheck, LogIn } from "lucide-react";
import { DAYS, INITIAL, TODAY, clock } from "../planner";
import { Card, GhostBtn, toneStyle } from "./parts";
import { StaffShell } from "./StaffTodayScreen";

// Örnek QR: yalnız "Shiftle ornek" yazısını taşır, hiçbir yere bağlanmaz.
const QR = "M0 0h7v1h-7zM9 0h1v1h-1zM11 0h2v1h-2zM14 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h2v1h-2zM11 1h1v1h-1zM14 1h1v1h-1zM20 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h2v1h-2zM12 2h1v1h-1zM14 2h1v1h-1zM16 2h3v1h-3zM20 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM9 3h1v1h-1zM11 3h1v1h-1zM14 3h1v1h-1zM16 3h3v1h-3zM20 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM16 4h3v1h-3zM20 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h1v1h-1zM11 5h2v1h-2zM14 5h1v1h-1zM20 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h7v1h-7zM8 7h5v1h-5zM0 8h2v1h-2zM3 8h1v1h-1zM6 8h2v1h-2zM9 8h2v1h-2zM14 8h3v1h-3zM18 8h2v1h-2zM1 9h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM7 9h1v1h-1zM11 9h1v1h-1zM13 9h1v1h-1zM15 9h6v1h-6zM2 10h2v1h-2zM5 10h2v1h-2zM10 10h1v1h-1zM12 10h3v1h-3zM18 10h1v1h-1zM20 10h1v1h-1zM0 11h1v1h-1zM2 11h1v1h-1zM5 11h1v1h-1zM8 11h2v1h-2zM11 11h2v1h-2zM14 11h1v1h-1zM17 11h1v1h-1zM0 12h1v1h-1zM2 12h6v1h-6zM9 12h1v1h-1zM15 12h2v1h-2zM20 12h1v1h-1zM8 13h8v1h-8zM17 13h3v1h-3zM0 14h7v1h-7zM8 14h3v1h-3zM12 14h5v1h-5zM18 14h2v1h-2zM0 15h1v1h-1zM6 15h1v1h-1zM10 15h1v1h-1zM15 15h1v1h-1zM0 16h1v1h-1zM2 16h3v1h-3zM6 16h1v1h-1zM9 16h4v1h-4zM15 16h2v1h-2zM0 17h1v1h-1zM2 17h3v1h-3zM6 17h1v1h-1zM8 17h1v1h-1zM10 17h1v1h-1zM12 17h6v1h-6zM19 17h2v1h-2zM0 18h1v1h-1zM2 18h3v1h-3zM6 18h1v1h-1zM10 18h3v1h-3zM15 18h2v1h-2zM20 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h1v1h-1zM11 19h3v1h-3zM15 19h2v1h-2zM0 20h7v1h-7zM8 20h2v1h-2zM14 20h3v1h-3zM19 20h1v1h-1z";

export function QrArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 21 21" shapeRendering="crispEdges" className={className}>
      <path d={QR} fill="#1c1713" />
    </svg>
  );
}

/** Vardiyalarım (web MyWeekCard): günler alt alta, vardiya görevin renginde, geçen günler soluk. */
export function StaffWeekScreen() {
  const mine = INITIAL.filter((s) => s.who === "Elif Şahin");
  return (
    <StaffShell tab="Vardiyalar" title="Vardiyalarım">
      <Card className="overflow-hidden pb-1.5">
        <p className="flex items-baseline justify-between px-3 pb-1.5 pt-3 text-[13px] font-semibold text-[#1c1713]">
          Bu hafta <span className="text-[11px] font-normal tabular-nums text-muted">7–13 Ara</span>
        </p>
        {DAYS.map((d, i) => {
          const s = mine.find((x) => x.day === i);
          return (
            <div key={d.n} className={clsx("flex items-center gap-2 px-3 py-1", i === TODAY && "bg-crema-soft")}>
              <span className="flex w-12 shrink-0 items-baseline gap-1.5">
                <span className="w-5 text-[14px] font-semibold tabular-nums text-[#1c1713]">{d.n}</span>
                <span className="text-[11px] text-muted">{d.short}</span>
              </span>
              {s ? (
                <span style={toneStyle(s.pos)} className={clsx("flex h-9 flex-1 items-center justify-between rounded-md px-2.5", i < TODAY ? "bg-tone-soft text-tone-ink" : "bg-tone text-white")}>
                  <span className="text-[13px] font-semibold tabular-nums tracking-[-0.02em]">{clock(s.from)}–{clock(s.to)}</span>
                  <span className="text-[11px]">{s.pos}</span>
                </span>
              ) : (
                <span className="px-2.5 text-[12px] leading-9 text-muted">Boş</span>
              )}
            </div>
          );
        })}
      </Card>
      <Card className="px-3 py-2.5">
        <p className="flex items-baseline justify-between text-[13px] font-semibold text-[#1c1713]">
          Gelecek hafta <span className="text-[11px] font-normal tabular-nums text-muted">14–20 Ara</span>
        </p>
        <p className="mt-1 text-[11px] text-muted">Henüz yayınlanan vardiyan yok.</p>
      </Card>
    </StaffShell>
  );
}

const DAYS_WORKED = [["9 Ara Çar", "07:00 – 15:05", "8 sa 5 dk"], ["7 Ara Pzt", "07:02 – 14:57", "7 sa 55 dk"]];

/** Saatlerim (web today/hours): kendi saatleri ve işletme açarsa tahmini kazancı. */
export function StaffHoursScreen() {
  return (
    <StaffShell tab="" title="Saatlerim" sub="Aralık 2026">
      <Card>
        <div className="grid grid-cols-2 divide-x divide-line">
          <div className="p-3">
            <p className="text-[11px] text-muted">Toplam saat</p>
            <p className="mt-1 whitespace-nowrap text-[17px] font-semibold tabular-nums leading-tight text-[#1c1713]">55 sa 30 dk</p>
          </div>
          <div className="p-3">
            <p className="text-[11px] text-muted">Tahmini kazancın</p>
            <p className="mt-1 whitespace-nowrap text-[17px] font-semibold tabular-nums leading-tight text-[#1c1713]">₺11.100</p>
            <p className="mt-0.5 text-[10px] text-muted">Saat ücretin ₺200</p>
          </div>
        </div>
        <p className="border-t border-line px-3 py-2 text-[10px] leading-snug text-muted">Ay kapanana kadar değişebilir. Vergi, kesinti, avans ve bahşiş hesaba katılmadı.</p>
      </Card>
      <Card className="overflow-hidden">
        <p className="border-b border-line px-3 py-2.5 text-[13px] font-semibold text-[#1c1713]">Hafta hafta</p>
        <p className="flex items-center gap-2 px-3 py-2.5 text-[12px] font-medium text-[#1c1713]">
          <span className="flex-1">7–13 Ara</span> 16 sa <ChevronDown className="size-3.5 rotate-180 text-muted" />
        </p>
        <ul className="space-y-2 bg-[#f5f2ee] px-3 py-2.5">
          {DAYS_WORKED.map(([day, time, total]) => (
            <li key={day} className="flex justify-between text-[11px] tabular-nums">
              <span><span className="block text-[#1c1713]">{day}</span><span className="text-muted">{time}</span></span>
              <span className="font-medium text-[#1c1713]">{total}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-[12px] font-medium text-[#1c1713]">
          <span className="flex-1">1–6 Ara</span> 39 sa 30 dk <ChevronDown className="size-3.5 text-muted" />
        </p>
      </Card>
    </StaffShell>
  );
}

/** Şubedeki ekrandaki kod telefon kamerasıyla okunur, giriş kaydı açılır (web QrScan). */
export function StaffScanScreen() {
  return (
    <div className="relative h-[560px]">
      <div className="scan-view absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#2b211b] text-center text-white">
        <span className="relative p-4">
          <span className="block rounded-lg bg-white p-3"><QrArt className="size-32" /></span>
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl"].map((c) => (
            <span key={c} className={clsx("absolute size-7 border-crema", c)} />
          ))}
        </span>
        <span className="max-w-44 text-[13px] leading-snug">Tezgâhtaki ekranda açık olan kodu kameranla okut</span>
      </div>
      <div className="scan-done absolute inset-0 flex items-center bg-[#faf8f5] px-4">
        <Card className="flex w-full flex-col items-center gap-2 px-5 py-8 text-center">
          <CircleCheck className="scan-tick size-11 text-[#2f6b41]" />
          <p className="text-[17px] font-semibold text-[#1c1713]">Giriş yapıldı</p>
          <p className="flex items-center gap-1.5 text-[12px] text-muted"><LogIn className="size-3.5" /> Saat 08:00</p>
          <GhostBtn className="mt-2 h-8! px-3!">Bugün ekranına dön</GhostBtn>
        </Card>
      </div>
    </div>
  );
}
