import { ArrowRight } from "lucide-react";
import clsx from "clsx";
import type { ModulePage } from "@/lib/modules";
import { REGISTER_URL } from "@/lib/config";
import { ButtonLink, Container } from "@/components/ui";
import ModuleIcon from "@/components/ModuleIcon";
import Breadcrumb from "@/components/Breadcrumb";
import Words from "@/components/cine/Words";
import Shell from "./Shell";
import ModuleScene from "./ModuleScene";

// Modül açılışı: her modülün kendi rengi ve kendi canlı sahnesi.
const THEME: Record<string, { bg: string; dark: boolean }> = {
  vardiya: { bg: "bg-crema", dark: false },
  gorev: { bg: "bg-terra", dark: true },
  "giris-cikis": { bg: "bg-night", dark: true },
  "ay-sonu": { bg: "bg-crema", dark: false },
  "vardiya-havuzu": { bg: "bg-foam-2", dark: false },
  izin: { bg: "bg-terra", dark: true },
  "stok-tedarik": { bg: "bg-foam", dark: false },
  hijyen: { bg: "bg-foam", dark: false },
  "egitim-beceri": { bg: "bg-crema", dark: false },
  "belge-takibi": { bg: "bg-foam-2", dark: false },
  "nabiz-takdir": { bg: "bg-terra", dark: true },
  raporlar: { bg: "bg-night", dark: true },
};

export default function ModuleOpening({ mod }: { mod: ModulePage }) {
  const { bg, dark } = THEME[mod.slug] ?? { bg: "bg-foam", dark: false };
  return (
    <Shell className={clsx(bg, dark && "stage")}>
      <ModuleIcon name={mod.icon} className="ghost-icon pointer-events-none absolute -bottom-24 -left-16 size-[28rem] opacity-10" />
      <Container className={clsx("relative grid items-center gap-8 py-8 sm:gap-12 sm:py-20 short:py-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]", dark ? "text-milk" : "text-espresso")}>
        <div className="min-w-0">
          <Breadcrumb
            crumbs={[{ name: "Ana sayfa", path: "/" }, { name: "Modüller", path: "/moduller" }, { name: mod.name, path: `/moduller/${mod.slug}` }]}
            icon={<ModuleIcon name={mod.icon} className="size-4" />}
          />
          <h1 className="mt-3 break-words sm:mt-4 font-display text-[clamp(2.5rem,5.6vw,5rem)] font-extrabold leading-[0.98] tracking-[-0.04em]">
            <Words text={mod.headline} />
          </h1>
          <p className="anim-enter mt-4 max-w-[52ch] max-sm:[animation-delay:200ms]! sm:mt-6 text-lead font-medium" style={{ animationDelay: "400ms" }}>
            {mod.sub}
          </p>
          <div className="anim-enter mt-6 flex flex-col gap-1 max-sm:[animation-delay:260ms]! sm:mt-8 sm:flex-row sm:gap-3" style={{ animationDelay: "500ms" }}>
            {/* Henüz açık olmayan modülde kayıt çağrısı yok. */}
            <ButtonLink href={mod.phase ? "/moduller" : REGISTER_URL} variant={dark ? "on-dark" : "primary"} size="lg">
              {mod.phase ? "Açık modülleri gör" : "Ücretsiz başla"}
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
            {!mod.phase && (
              <ButtonLink href="/moduller" variant={dark ? "on-dark-secondary" : "secondary"} size="lg" className="max-sm:h-11! max-sm:shadow-none!">
                Tüm modüller
              </ButtonLink>
            )}
          </div>
        </div>
        <div className="anim-enter min-w-0 text-espresso" style={{ animationDelay: "250ms" }}>
          <ModuleScene visual={mod.visual} soon={!!mod.phase} />
        </div>
      </Container>
    </Shell>
  );
}
