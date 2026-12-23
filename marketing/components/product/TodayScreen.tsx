import clsx from "clsx";
import type { CSSProperties } from "react";
import { ArrowRight, CalendarPlus, ChevronRight, ListPlus, Megaphone, NotebookPen, QrCode, UserPlus } from "lucide-react";
import { INITIAL, TODAY, clock } from "../planner";
import { Card, GhostBtn, PageHead, POSITIONS, at, toneStyle } from "./parts";

// web/components/dashboard minyatürü: kısayollar, günün saat çizgisi, senden beklenenler. Geçen saat soluk, kalan
// saat dolu; "şu an" çizgisi sahne görününce sabahtan yürür. Sayılar deneme çizelgesinden (planner.ts) gelir.
const FROM = 7;
const TO = 23;
const NOW = 12.5;
const pct = (h: number) => `${((h - FROM) / (TO - FROM)) * 100}%`;
const ROWS = INITIAL.filter((s) => s.day === TODAY && s.who)
  .sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.from - b.from);
const WORKING = ROWS.filter((s) => s.from <= NOW && NOW < s.to).length;
const TOMORROW = INITIAL.filter((s) => s.day === TODAY + 1 && s.who);
const SHORTCUTS = [
  { icon: CalendarPlus, label: "Vardiya" },
  { icon: ListPlus, label: "Görev" },
  { icon: NotebookPen, label: "Not" },
  { icon: Megaphone, label: "Duyuru" },
  { icon: QrCode, label: "QR" },
];

export default function TodayScreen() {
  return (
    <div className="@container">
      <PageHead title="İyi günler, Zeynep" sub="11 Aralık Cuma">
        {SHORTCUTS.map(({ icon: Icon, label }) => (
          <GhostBtn key={label} className="@max-[28rem]:px-1.5">
            <Icon className="size-3 text-muted" />
            <span className="@max-[28rem]:hidden">{label}</span>
          </GhostBtn>
        ))}
      </PageHead>

      <Card className="overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-3 pb-2 pt-2.5">
          <div>
            <p className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[#1c1713]">Şu an {WORKING} kişi vardiyada</p>
            <p className="mt-0.5 text-[11px] text-muted"><span className="mr-1 font-medium tabular-nums text-[#1c1713]">15:00</span>Deniz Koç çıkıyor</p>
          </div>
          <span className="flex items-center gap-1 pt-0.5 text-[11px] text-muted">Çizelge <ArrowRight className="size-3" /></span>
        </div>

        {/* Sütunlar: görev, isim, çizgi, saat. Dar kapta çizgi ismin altına iner. */}
        <div className="relative px-3 pb-2.5 [--name:5.5rem] [--role:3.25rem] [--time:4.75rem] @min-[28rem]:pt-5">
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-[calc(0.75rem+var(--role)+var(--name)+1rem)] right-[calc(0.75rem+var(--time)+0.5rem)] hidden text-[10px] leading-4 tabular-nums text-muted @min-[28rem]:block"
          >
            {[7, 11, 15, 19, 23].map((h) => <span key={h} className="absolute bottom-2.5 top-5 w-px bg-line" style={{ left: pct(h) }} />)}
            {[7, 19].map((h) => <span key={h} className="absolute top-0 -translate-x-1/2" style={{ left: pct(h) }}>{clock(h)}</span>)}
            {/* Eksen genişliğindeki katman kaydırılır: soldaki çizgi saatin yerine gelir. */}
            <span className="act act-now absolute inset-0 z-1" style={{ "--to": pct(NOW), "--at": "350ms" } as CSSProperties}>
              <span className="absolute bottom-2.5 left-0 top-0 w-px bg-[#1c1713]">
                <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded bg-[#1c1713] px-1 font-medium text-white">{clock(NOW)}</span>
              </span>
            </span>
          </div>
          <ul>
            {ROWS.map((s, k) => {
              const first = s.pos !== ROWS[k - 1]?.pos;
              return (
                <li key={s.id} className={clsx("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-1 text-[11px] leading-4 @min-[28rem]:grid-cols-[var(--role)_var(--name)_minmax(0,1fr)_var(--time)]", first && k > 0 && "@min-[28rem]:pt-1.5")}>
                  <span className="text-muted @max-[28rem]:hidden">{first && s.pos}</span>
                  <span className={clsx("whitespace-nowrap", s.from <= NOW ? "font-medium text-[#1c1713]" : "text-[#1c1713]")}>{s.who}</span>
                  <span className="whitespace-nowrap text-right tabular-nums text-[#1c1713] @min-[28rem]:order-1">{clock(s.from)}–{clock(s.to)}</span>
                  <span style={toneStyle(s.pos)} className="relative h-1.5 @max-[28rem]:col-span-2 @max-[28rem]:mt-0.5 @max-[28rem]:rounded-full @max-[28rem]:bg-[#f5f2ee] @min-[28rem]:h-2">
                    <span className="absolute inset-y-0 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--tone)_26%,white)]" style={{ left: pct(s.from), right: `calc(100% - ${pct(s.to)})` }}>
                      <span className="absolute inset-y-0 right-0 bg-tone" style={{ left: `${Math.max(0, ((NOW - s.from) / (s.to - s.from)) * 100)}%` }} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="flex items-center justify-between border-t border-line px-3 py-1.5 text-[11px] text-muted">
          <span><span className="mr-1 font-medium text-[#1c1713]">Yarın</span>{TOMORROW.length} kişi, ilk vardiya {clock(Math.min(...TOMORROW.map((s) => s.from)))}</span>
          <ChevronRight className="size-3" />
        </p>
      </Card>

      <div className="mt-2.5 grid items-start gap-2.5 @min-[28rem]:grid-cols-2">
        <div className="act" style={at(900)}>
          <Card className="px-3 py-2.5">
            <p className="text-[12px] font-semibold text-[#1c1713]">Dikkat isteyenler</p>
            <p className="mt-2 flex items-start gap-2 text-[11px] leading-4">
              <UserPlus className="mt-px size-3.5 shrink-0 text-muted" />
              <span className="flex-1"><span className="block font-medium text-[#1c1713]">1 açık vardiya</span><span className="text-muted">Bu hafta kimseye atanmadı</span></span>
              <ChevronRight className="mt-0.5 size-3 text-muted" />
            </p>
          </Card>
        </div>
        <div className="act" style={at(1100)}>
          <Card className="px-3 py-2.5">
            <p className="text-[12px] font-semibold text-[#1c1713]">İzinler</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5 text-[11px] leading-4">
              <span><span className="block font-medium text-[#1c1713]">Hakan Yıldız izin istiyor</span><span className="text-muted">18 Ara, mazeret izni</span></span>
              <span className="ml-auto flex items-center gap-2.5 font-medium">
                <span className="text-muted">Reddet</span>
                <span className="inline-flex h-6 items-center rounded-md bg-[#2e6a3f] px-2 text-white">Onayla</span>
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
