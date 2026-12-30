import { Check } from "lucide-react";
import Hand from "./Hand";
import { Avatar, Card, GhostBtn, PageHead, Pill, PrimaryBtn, ShiftBlock, at } from "./parts";

// web PoolBoard minyatürü: nedeni yazılarak bırakılan vardiyayı aynı pozisyondan biri alır, yönetici onaylar. Örnek veri.
export default function PoolScreen() {
  return (
    <div className="@container">
      <PageHead title="Vardiya havuzu" sub="Bırakılan ve açık vardiyalar" />
      <div className="grid gap-2.5 @min-[30rem]:grid-cols-2">
        <Card className="p-3">
          <p className="text-[12px] font-semibold text-[#1c1713]">Onay bekleyen</p>
          <div className="mt-2.5 flex items-center gap-2.5">
            <Avatar name="Mert Aydın" className="size-8 text-[11px]" />
            <span className="min-w-0 text-[12px] leading-tight">
              <span className="block font-medium text-[#1c1713]">Mert Aydın</span>
              <span className="text-muted">vardiyasını bıraktı</span>
            </span>
          </div>
          <p className="mt-2 w-fit rounded-lg rounded-tl-sm bg-[#f5f2ee] px-2.5 py-1 text-[11px] text-[#3a322b]">Kardeşimin nikâhı var</p>
          <ShiftBlock pos="Kasiyer" title="12 Ara Cmt" start="16:00" end="23:00" className="my-2.5 px-2.5! py-2! text-[12px]!" />
          <div className="act flex items-center gap-2.5" style={at(700)}>
            <Avatar name="Selin Arslan" className="size-8 text-[11px]" />
            <span className="min-w-0 text-[12px] leading-tight">
              <span className="block font-medium text-[#1c1713]">Selin Arslan</span>
              <span className="text-muted">almak istiyor</span>
            </span>
          </div>
          <div className="act mt-3 flex items-center gap-1.5" style={at(1200)}>
            <PrimaryBtn className="relative">Onayla<Hand at={1100} /></PrimaryBtn>
            <GhostBtn>Reddet</GhostBtn>
          </div>
          <p className="act mt-2.5 flex items-center gap-1.5 rounded-md bg-ok-soft px-2.5 py-2 text-[11px] font-medium text-[#2e6a3f]" style={at(2350)}>
            <Check className="size-3.5 shrink-0" strokeWidth={3} /> Vardiya artık Selin&apos;in, çizelge güncellendi
          </p>
        </Card>
        <Card className="self-start p-3">
          <p className="text-[12px] font-semibold text-[#1c1713]">Açık vardiyalar</p>
          <ul className="mt-2.5 space-y-2.5">
            {[
              { d: "13 Ara Paz", s: "16:00", e: "23:00", pos: "Kasiyer" as const },
              { d: "15 Ara Sal", s: "07:00", e: "15:00", pos: "Satış" as const },
            ].map((r) => (
              <li key={r.d}>
                <ShiftBlock open pos={r.pos} title={r.d} start={r.s} end={r.e} className="px-2.5! py-2! text-[12px]!" />
                <p className="mt-1 text-[11px] text-muted">{r.pos} olanlar görür ve alabilir</p>
              </li>
            ))}
          </ul>
          <div className="mt-2.5"><Pill>Onay modu açık</Pill></div>
        </Card>
      </div>
    </div>
  );
}
