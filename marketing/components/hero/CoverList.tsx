import clsx from "clsx";
import { Check, X } from "lucide-react";
import { DAYS, candidates, clock, hours, type Shift } from "../planner";
import { Avatar } from "../product/parts";

// "Yerine kişi bul" (web/components/schedule/CoverModal) küçük hâli: seç, sor, ilk kabul eden alır.
export type Cover = { shift: Shift; picked: string[]; declined: string[]; asked: boolean };

export default function CoverList({ cover, shifts, onToggle, onAsk, onClose }: {
  cover: Cover;
  shifts: Shift[];
  onToggle: (name: string) => void;
  onAsk: () => void;
  onClose: () => void;
}) {
  const { shift: s, picked, declined, asked } = cover;
  return (
    <div role="group" aria-label="Yerine kişi bul" className="phone-in overflow-hidden rounded-xl bg-white font-sans text-[#1c1713] shadow-frame ring-1 ring-line">
      <div className="flex items-start justify-between gap-2 border-b border-line py-1.5 pl-3 pr-1">
        <p className="py-1 text-[13px] font-semibold leading-tight">
          Yerine kişi bul
          <span className="block text-[11px] font-normal tabular-nums text-muted">
            {DAYS[s.day].long} {clock(s.from)}–{clock(s.to)}, {s.pos}
          </span>
        </p>
        <button type="button" aria-label="Kapat" onClick={onClose} className="flex size-11 items-center justify-center rounded-md text-muted hover:bg-foam md:size-8">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <ul className="divide-y divide-line">
        {candidates(shifts, s).map((c) => {
          const on = picked.includes(c.name);
          const no = declined.includes(c.name);
          const off = c.group === 2 || no || asked;
          return (
            <li key={c.name}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={off}
                data-pick={c.name}
                onClick={() => onToggle(c.name)}
                className={clsx("flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left transition-colors", !off && "hover:bg-foam", c.group === 2 && "opacity-60")}
              >
                <span className={clsx("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-[#2e1e16] bg-[#2e1e16] text-white" : "border-[#d6cec3]")}>
                  {on && <Check className="size-3" strokeWidth={3.5} aria-hidden="true" />}
                </span>
                <Avatar name={c.name} />
                <span className="min-w-0 text-[12px] leading-tight">
                  <span className="block font-medium">{c.name}</span>
                  <span className="text-[11px] tabular-nums text-muted">
                    {no ? "Gelemiyor" : (c.note ?? `Bu hafta ${hours(c.now)} sa, bununla ${hours(c.after)} sa`)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line p-2">
        <button
          type="button"
          data-ask=""
          disabled={asked || picked.length === 0}
          onClick={onAsk}
          className="h-11 w-full rounded-lg bg-[#2e1e16] text-[12px] font-medium text-[#fbf4ea] transition-colors hover:bg-espresso disabled:bg-[#f0ece6] disabled:text-muted md:h-9"
        >
          {asked ? "Yanıt bekleniyor" : picked.length ? `${picked.length} kişiye sor` : "Sorulacak kişi seç"}
        </button>
      </div>
    </div>
  );
}
