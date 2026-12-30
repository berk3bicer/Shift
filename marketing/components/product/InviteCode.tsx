import { Check } from "lucide-react";
import { QrArt } from "./Qr";
import { at } from "./parts";

/** Davet kodu penceresi (web InviteCodeModal). `compact`: dar karoda açıklama cümlesi yok. */
export default function InviteCode({ compact }: { compact?: boolean }) {
  return (
    <span className="mx-auto block w-full max-w-[22rem] rounded-xl bg-white p-4 text-center text-[#1c1713] shadow-frame">
      <span className="block text-[15px] font-semibold leading-tight">Can Aksoy için davet kodu</span>
      <span className="mx-auto mt-3 block w-fit rounded-lg border border-line p-2.5">
        <QrArt className="size-28" />
      </span>
      {!compact && <span className="mt-2.5 block text-[12px] leading-snug text-[#3a322b]">Kişi kendi telefonunun kamerasıyla okutsun. E-postasını ve şifresini kendi yazar.</span>}
      <span className="mt-2 block text-[11px] tabular-nums text-muted">14:32 geçerli</span>
      <span className="act act-pop mt-3 flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-ok-soft px-3 py-1 text-[12px] font-medium text-[#2e6a3f]" style={at(1800)}>
        <Check className="size-3.5 shrink-0" strokeWidth={3} /> Can Aksoy hesabını açtı.
      </span>
    </span>
  );
}
