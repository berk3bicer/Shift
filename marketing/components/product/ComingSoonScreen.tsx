import { Card, PageHead, Pill } from "./parts";

/** Henüz yayında olmayan modüller (stok, hijyen) için dürüst yer tutucu. */
export default function ComingSoonScreen({ name }: { name: string }) {
  return (
    <div>
      <PageHead title={name} />
      <Card className="flex flex-col items-start gap-2 p-5">
        <Pill tone="accent">Yakında</Pill>
        <p className="text-[13px] font-semibold text-[#1c1713]">{name} üzerinde çalışıyoruz.</p>
        <p className="max-w-[40ch] text-[11px] leading-snug text-muted">
          Bu modül henüz yayında değil. Hazır olduğunda panelde bu menüde görünecek.
        </p>
      </Card>
    </div>
  );
}
