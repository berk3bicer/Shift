import { Container } from "@/components/ui";
import Words from "@/components/cine/Words";
import Shell from "./Shell";

// Rehber açılışı: dergi kapağı. Dev "45" (yasal haftalık saat) ve içindekiler.
export default function GuideOpening({ items }: { items: string[] }) {
  return (
    <Shell className="bg-crema">
      <Container className="py-8 text-espresso sm:py-20">
        <p className="flex flex-wrap justify-between gap-2 border-b-2 border-espresso pb-3 text-sm font-semibold">
          <span>Ekip yönetimi rehberi · Hazırlayan: Shiftle</span>
          <span>Son kontrol: Aralık 2026</span>
        </p>
        <div className="mt-8 grid items-center gap-8 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <h1 className="break-words font-display text-[clamp(2.5rem,6.4vw,5.75rem)] font-extrabold leading-[0.97] tracking-[-0.04em]">
              <Words text="Dar marjda ekip yönetmek, rakamlarla." />
            </h1>
            <p className="anim-enter mt-6 max-w-[52ch] text-lead font-medium" style={{ animationDelay: "400ms" }}>
              Kanunun sınırı, kârın payı, ekibin devri. Her rakamın yanında kaynağı var; kendi anketimiz olmadığı yerde sayı vermiyoruz.
            </p>
          </div>
          <svg viewBox="0 0 200 200" role="img" aria-label="Haftalık yasal çalışma sınırı 45 saat" className="mx-auto w-full max-w-[14rem] sm:max-w-[20rem]">
            <circle cx="100" cy="100" r="88" fill="none" stroke="rgb(36 23 15 / 0.18)" strokeWidth="14" />
            <circle cx="100" cy="100" r="88" fill="none" stroke="var(--espresso)" strokeWidth="14" pathLength="168" strokeDasharray="45 168" className="arc45" transform="rotate(-90 100 100)" />
            <text x="100" y="112" textAnchor="middle" fontSize="78" fontWeight="800" fill="var(--espresso)" className="font-display">45</text>
            <text x="100" y="140" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--espresso)">saat / 168 saatlik hafta</text>
          </svg>
        </div>
        <ol className="mt-8 sm:mt-12 grid gap-px overflow-hidden rounded-3xl bg-espresso sm:grid-cols-2 lg:grid-cols-4">
          {items.map((t, i) => (
            <li key={t} className="bg-crema">
              <a href={`#bulgu-${i + 1}`} className="guide-link flex h-full min-h-14 items-center gap-4 px-5 py-3 sm:flex-col sm:items-start sm:gap-3 sm:py-5">
                <span className="w-6 shrink-0 font-display text-3xl font-extrabold sm:w-auto sm:text-4xl">{i + 1}</span>
                <span className="text-[0.9375rem] font-semibold leading-snug">{t}</span>
              </a>
            </li>
          ))}
        </ol>
      </Container>
    </Shell>
  );
}
