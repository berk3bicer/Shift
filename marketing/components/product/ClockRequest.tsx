import { Check, LogIn, Pencil } from "lucide-react";
import Hand from "./Hand";
import { Avatar, GhostBtn, PrimaryBtn, at } from "./parts";

const WHO = "Mert Aydın";

/** "Onay bekleyenler" satırı (web ClockRequests): kod okutulmadan yapılan giriş. Sahnede imleç onaylar, düğmelerin yerine sonuç yazar. */
export default function ClockRequest({ delay = 300 }: { delay?: number }) {
  return (
    <span className="@container block text-[#1c1713]">
      <span className="grid items-center gap-x-5 gap-y-3 @min-[30rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
        <span className="flex items-start gap-2.5">
          <Avatar name={WHO} className="size-9 text-[12px]" />
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold leading-tight">{WHO}</span>
            <span className="mt-0.5 block text-[11.5px] tabular-nums text-muted">Bugün, vardiyası <span className="whitespace-nowrap">16:00–23:00</span></span>
            <span className="mt-1.5 block w-fit rounded-lg rounded-tl-sm bg-[#f5f2ee] px-2 py-1 text-[11.5px]">Kameram açılmıyor</span>
          </span>
        </span>
        <span className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warn-soft text-warn-ink"><LogIn className="size-4" /></span>
          <span>
            <span className="block text-[16px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">15:58 <span className="text-[12px] font-medium tracking-normal text-[#3a322b]">giriş</span></span>
            <span className="block text-[11.5px] text-muted">vardiyasından 2 dk önce</span>
          </span>
        </span>
        <span className="grid">
          <span className="act act-out flex gap-1.5 [grid-area:1/1]" style={at(delay + 1250)}>
            <PrimaryBtn className="relative h-9! flex-1 bg-ok! text-[12px]!"><Check className="size-3.5" /> Onayla<Hand at={delay} /></PrimaryBtn>
            <GhostBtn className="h-9! flex-1 text-[12px]!"><Pencil className="size-3" /> Saati düzelt</GhostBtn>
          </span>
          <span className="act flex items-center gap-1.5 rounded-md bg-ok-soft px-3 text-[12px] font-medium text-[#2e6a3f] [grid-area:1/1]" style={at(delay + 1400)}>
            <Check className="size-3.5 shrink-0" strokeWidth={3} /> 15:58 girişi onaylandı
          </span>
        </span>
      </span>
    </span>
  );
}
