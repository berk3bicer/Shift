import { Section, SectionHeading } from "@/components/ui";

/** Aynı an iki kez: bugün nasıl, Shiftle ile nasıl. */
export default function Scene({ when, before, after, soon }: { when: string; before: string; after: string; soon?: boolean }) {
  return (
    <Section>
      <SectionHeading title={when} />
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <div data-rise className="rounded-[2rem] border-2 border-dashed border-line-strong p-7 sm:p-10">
          <h3 className="text-base font-semibold text-espresso">Bugün çoğu işletmede</h3>
          <p className="mt-4 text-[clamp(1.25rem,2vw,1.625rem)] font-medium leading-snug text-muted">{before}</p>
        </div>
        <div data-rise className="stage rounded-[2rem] bg-night p-7 sm:p-10">
          <h3 className="text-base font-semibold text-crema">{soon ? "Shiftle'nin hedefi" : "Shiftle ile"}</h3>
          <p className="mt-4 text-[clamp(1.25rem,2vw,1.625rem)] font-medium leading-snug text-milk">{after}</p>
        </div>
      </div>
    </Section>
  );
}
