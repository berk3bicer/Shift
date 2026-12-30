import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import clsx from "clsx";
import { MODULE_PAGES } from "@/lib/modules";
import ModuleIcon from "@/components/ModuleIcon";
import { Container } from "@/components/ui";
import Words from "@/components/cine/Words";
import Shell from "./Shell";

// /moduller açılışı: bütün modüller bir masaya dağıtılır; üzerine gelinen karo doğrulur.
const NIGHT = "bg-night text-milk", CREMA = "bg-crema text-espresso", TERRA = "bg-terra text-milk", MILK = "bg-milk text-espresso", FOAM = "bg-foam-2 text-espresso";
const TILES = [NIGHT, CREMA, MILK, TERRA, FOAM, MILK, CREMA, NIGHT, TERRA, FOAM, NIGHT, CREMA];
const TILT = [-5, 3, -2, 4, -3, 2, -3, 5, -2, 3, -4, 2];

export default function ModulesBoard() {
  return (
    <Shell className="bg-foam">
      <Container className="py-9 sm:py-24">
        <h1 className="max-w-[13ch] break-words font-display text-mega text-espresso">
          <Words text="Her iş için bir modül." />
        </h1>
        <p className="anim-enter mt-5 sm:mt-6 max-w-[56ch] text-lead text-espresso" style={{ animationDelay: "350ms" }}>
          Çizelgeyle başlayan hafta, giriş kaydıyla sürer, ay sonu toplamıyla kapanır. Her adımın kendi ekranı var; hepsi aynı veriyi okur.
        </p>
        <ul className="mt-8 grid grid-cols-2 gap-2.5 sm:mt-16 sm:gap-3 lg:grid-cols-4">
          {MODULE_PAGES.map((m, i) => (
            <li key={m.slug} className="deal" style={{ "--i": i, "--r": `${TILT[i % 12]}deg` } as CSSProperties}>
              <Link
                href={`/moduller/${m.slug}`}
                className={clsx("tile group flex h-full min-h-36 flex-col justify-between gap-5 rounded-3xl p-4 sm:min-h-56 sm:p-6", TILES[i % 12])}
              >
                <span className="flex items-start justify-between gap-2">
                  <ModuleIcon name={m.icon} className="size-8 sm:size-10" />
                  <ArrowUpRight aria-hidden="true" className="size-6 shrink-0 transition-transform duration-300 group-hover:rotate-45" />
                </span>
                <span>
                  <span className="block break-words font-display text-[clamp(1.125rem,2vw,1.5rem)] font-bold leading-tight tracking-[-0.02em]">{m.name}</span>
                  <span className="mt-1.5 block text-sm font-semibold">{m.phase ? "Planlanıyor" : "Yayında"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </Shell>
  );
}
