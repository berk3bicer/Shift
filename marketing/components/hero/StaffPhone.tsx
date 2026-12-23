import clsx from "clsx";
import { CalendarCheck, CircleHelp } from "lucide-react";
import ShiftleMark from "../ShiftleMark";
import { DAYS, clock, type Shift } from "../planner";
import { Avatar, ShiftBlock } from "../product/parts";

// Çizelgede yapılanın çalışan tarafı: geniş ekranda panelin yanına gelen telefon, dar ekranda bildirim.
// Metinler üründen (web/components/staff/StaffCover, NotificationText).

export type Phone = { who: string; view: "week" | "ask" | "mine"; shift?: Shift };

const when = (s: Shift) => `${DAYS[s.day].n} Aralık ${DAYS[s.day].long}`;

function textOf(phone: Phone, count: number) {
  if (phone.view === "ask") return { title: "Gelebilir misin?", text: "İlk kabul eden vardiyayı alır." };
  if (phone.view === "mine") return { title: "Vardiya senin", text: "Vardiyalarım sayfasında görebilirsin." };
  return { title: "Vardiya programı yayınlandı", text: `7–13 Aralık: ${count} vardiyan yayınlandı.` };
}

function Answers({ onAnswer, className, dark }: { onAnswer: (yes: boolean) => void; className?: string; dark?: boolean }) {
  const b = "h-11 rounded-lg text-[13px] font-medium transition-colors";
  return (
    <div className={clsx("grid grid-cols-2 gap-1.5", className)}>
      <button type="button" onClick={() => onAnswer(false)} className={clsx(b, dark ? "bg-espresso-2 text-milk" : "border border-[#d6cec3] bg-white text-[#3a322b] hover:bg-foam")}>
        Gelemem
      </button>
      <button type="button" data-answer="" onClick={() => onAnswer(true)} className={clsx(b, dark ? "bg-crema text-espresso" : "bg-[#2e1e16] text-[#fbf4ea] hover:bg-espresso")}>
        Gelirim
      </button>
    </div>
  );
}

export default function StaffPhone({ phone, shifts, onAnswer }: { phone: Phone; shifts: Shift[]; onAnswer: (yes: boolean) => void }) {
  const week = shifts.filter((s) => s.who === phone.who).sort((a, b) => a.day - b.day);
  const { title, text } = textOf(phone, week.length);
  const ask = phone.view === "ask" ? phone.shift : undefined;
  const Icon = ask ? CircleHelp : CalendarCheck;
  const label = `Çalışan telefonu, ${phone.who}: ${title}`;

  return (
    <>
      <div
        role="group"
        aria-label={label}
        className="phone-in absolute -left-3 top-16 z-20 hidden w-[10.5rem] rounded-[1.9rem] bg-espresso p-1.5 font-sans shadow-frame ring-1 ring-espresso-line lg:block xl:-left-14 xl:w-[13.25rem]"
      >
        <div className="relative overflow-hidden rounded-[1.55rem] bg-[#faf8f5] px-2.5 pb-3 pt-7 text-[#1c1713]">
          <span className="absolute left-1/2 top-2 h-3.5 w-14 -translate-x-1/2 rounded-full bg-espresso" />
          <p className="flex items-center gap-1.5 text-[12px] font-semibold">
            <Avatar name={phone.who} className="size-6 text-[9px]" /> {phone.who}
          </p>
          <div key={phone.view} className="anim-swap mt-2.5 rounded-xl border border-line bg-white p-2.5 shadow-[var(--shadow-chip)]">
            <p className="flex items-start gap-1.5 text-[12px] font-semibold leading-tight">
              <Icon className="size-3.5 shrink-0 text-[#b45309]" aria-hidden="true" /> {title}
            </p>
            {ask ? (
              <>
                <p className="mt-2 text-[12px] text-muted">{when(ask)}</p>
                <p className="whitespace-nowrap text-[15px] font-semibold leading-tight tracking-[-0.02em] tabular-nums xl:text-[17px]">{clock(ask.from)} – {clock(ask.to)}</p>
                <Answers onAnswer={onAnswer} className="mt-2.5 max-xl:grid-cols-1!" />
              </>
            ) : (
              <p className="mt-1 text-[11px] leading-snug text-muted">{text}</p>
            )}
          </div>
          <ul className="mt-2.5 space-y-1">
            {week.map((s) => (
              <li key={s.id} className={clsx("flex items-center gap-2 rounded-md", phone.view === "mine" && phone.shift?.id === s.id && "ring-2 ring-crema ring-offset-2")}>
                <span className="w-7 shrink-0 text-[11px] text-muted">{DAYS[s.day].short}</span>
                <span className="min-w-0 flex-1">
                  <ShiftBlock pos={s.pos} start={clock(s.from)} end={clock(s.to)} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div
        role="group"
        aria-label={label}
        className="phone-in absolute inset-x-2 top-10 z-30 rounded-2xl bg-night p-3.5 font-sans text-milk shadow-frame ring-1 ring-espresso-line lg:hidden"
      >
        <div key={phone.view} className="anim-swap">
          <div className="flex items-start gap-2.5">
            <ShiftleMark variant="onDark" className="size-8 shrink-0" />
            <div className="min-w-0 leading-snug">
              <p className="text-[13px] text-foam-ink">Çalışan telefonu: {phone.who}</p>
              <p className="text-[15px] font-semibold">{title}</p>
              <p className="text-[13px] tabular-nums text-foam-ink">{ask ? `${when(ask)} ${clock(ask.from)}–${clock(ask.to)}` : text}</p>
            </div>
          </div>
          {ask && <Answers dark onAnswer={onAnswer} className="mt-3" />}
        </div>
      </div>
    </>
  );
}
