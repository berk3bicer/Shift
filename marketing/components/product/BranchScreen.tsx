import clsx from "clsx";
import ShiftleMark from "../ShiftleMark";
import BigClock from "./BigClock";
import { QrArt } from "./Qr";
import { at } from "./parts";

// Şube ekranı (web ClockScreen): işletmedeki cihaz (bilgisayar, tablet; belli bir cihaz gibi anlatılmaz). Açık yüzde yalnız kod, koyu yüzde saat ve ne yapılacağı.
// Sahnede bir kez dakika döner: yeni kod iner, saat 07:59'dan 08:00'e geçer, 20 saniyelik ilk blok dolmaya başlar.
// Ölçüler kabın genişliğinden gelir (cqi). [data-play] içinde kullan.
export default function BranchScreen({ delay = 0, className }: { delay?: number; className?: string }) {
  return (
    <span className={clsx("@container block", className)}>
      <span className="flex aspect-[16/10] rounded-[2.4cqi] bg-[#0f0905] p-[1.3cqi] font-sans shadow-frame ring-1 ring-espresso-line">
        <span className="flex flex-1 overflow-hidden rounded-[1.3cqi] bg-[#2e1e16] text-milk">
          <span className="grid w-[47%] shrink-0 place-items-center bg-[#faf8f5]">
            <span className="relative block w-[76%]">
              <QrArt className="block w-full" />
              <span className="code-in absolute inset-0 bg-[#faf8f5]" style={at(delay)}><QrArt code={1} className="block w-full" /></span>
            </span>
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-between p-[4.6cqi]">
            <span className="flex items-center gap-[1.8cqi] text-[max(10px,3.3cqi)] font-medium leading-none">
              <ShiftleMark variant="onDark" className="size-[1.7em]" /> Kadıköy
            </span>
            <span className="block w-fit">
              <span className="block text-[max(10px,2.9cqi)] leading-none text-foam-ink @max-[17rem]:hidden">11 Aralık Cuma</span>
              <BigClock time="08:00" from="07:59" delay={delay} className="-ml-[0.04em] text-[14.5cqi]" />
              <span className="flex gap-[1.4cqi]">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="relative h-[1.6cqi] min-h-1 flex-1 overflow-hidden rounded-[2px] bg-espresso-line">
                    <span className={clsx("minute-done absolute inset-0", i === 2 ? "bg-crema" : "bg-[#e8d5c0]")} style={at(delay + i * 50)} />
                    {i === 0 && <span className="minute-fill absolute inset-0 bg-crema" style={at(delay)} />}
                  </span>
                ))}
              </span>
            </span>
            <span className="block text-[max(9.5px,4cqi)] font-semibold leading-[1.18] tracking-[-0.02em]">Giriş ve çıkış için telefonunla okut</span>
          </span>
        </span>
      </span>
    </span>
  );
}
