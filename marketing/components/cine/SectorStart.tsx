import { Container, SectionHeading } from "@/components/ui";
import { GROUPS, SECTORS, dayLabel } from "@/lib/sectors";
import SectorPicker, { type SectorChoice } from "./SectorPicker";

// Ana sayfa: alanını seç, hazır gelen listeleri gör. Sunucu bileşeni: paket dosyasından istemciye yalnız minyatürün
// gösterdiği alanlar geçer.
const SHOWN = 5;

export default function SectorStart() {
  const choices: SectorChoice[] = SECTORS.map((s) => ({
    slug: s.slug,
    group: s.group,
    preview: {
      name: s.name,
      positions: s.positions,
      lists: s.lists.slice(0, SHOWN).map((l) => ({
        name: l.name,
        type: l.type,
        meta: `${l.position ?? "Herkes"}, ${dayLabel(l.days).toLocaleLowerCase("tr")}`,
      })),
      more: Math.max(0, s.lists.length - SHOWN),
    },
  }));

  return (
    <section id="sektorler" className="py-14 sm:py-24">
      <Container>
        <SectionHeading
          title="Alanını seç, listelerin hazır gelsin."
          lead="Pozisyonlar, açılış ve kapanış listeleri, sık verilen görevler ve eğitim kartları kurulumda alanına göre gelir. İstemediğini çıkarır, sonra her birini değiştirirsin."
        />
        <SectorPicker choices={choices} groups={GROUPS} />
      </Container>
    </section>
  );
}
