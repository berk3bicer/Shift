import { Card, PageHead, Pill, ShiftChip } from "./parts";

export default function PoolScreen() {
  return (
    <div>
      <PageHead title="Vardiya Havuzu" sub="Bırakılan ve açık vardiyalar" />
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-[#1c1713]">Havuza bırakılanlar</p>
          <div className="space-y-1.5">
            {[
              { n: "Mert Aydın", d: "Cmt 12", s: "16:00", e: "23:00", st: "Onay bekliyor", tone: "warn" as const },
              { n: "Hakan Yıldız", d: "Paz 13", s: "16:00", e: "23:00", st: "Alıcı bekliyor", tone: "neutral" as const },
            ].map((r) => (
              <Card key={r.d} className="flex items-center gap-2 p-2">
                <div className="w-[96px] shrink-0"><ShiftChip name={r.n} start={r.s} end={r.e} /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#1c1713]">{r.d}</p>
                  <Pill tone={r.tone}>{r.st}</Pill>
                </div>
              </Card>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-[#1c1713]">Açık vardiyalar</p>
          <div className="space-y-1.5">
            {[
              { d: "Paz 13", s: "16:00", e: "23:00" },
              { d: "Sal 15", s: "07:00", e: "15:00" },
            ].map((r) => (
              <Card key={r.d} className="flex items-center gap-2 p-2">
                <div className="w-[96px] shrink-0"><ShiftChip start={r.s} end={r.e} /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#1c1713]">{r.d}</p>
                  <p className="text-[10px] text-muted">Aynı pozisyon alabilir</p>
                </div>
                <span className="inline-flex h-6 items-center rounded-md border border-[#d6cec3] px-2 text-[10px] font-medium text-[#3a322b]">Açık</span>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
