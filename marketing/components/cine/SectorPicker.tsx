"use client";

import { useState } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui";
import PanelFrame from "@/components/product/PanelFrame";
import SetupScreen, { type SetupPreview } from "@/components/product/SetupScreen";

export type SectorChoice = { slug: string; group: number; preview: SetupPreview };

// Alan seçimi: geniş ekranda gruplu düğmeler, dar ekranda tek liste; yanında paneldeki kurulum ekranı.
export default function SectorPicker({ choices, groups }: { choices: SectorChoice[]; groups: string[] }) {
  const [slug, setSlug] = useState("restoran");
  const [changed, setChanged] = useState(false);
  const current = choices.find((c) => c.slug === slug) ?? choices[0];
  const pick = (next: string) => {
    setSlug(next);
    setChanged(true);
  };
  const byGroup = groups.map((name, g) => ({ name, items: choices.filter((c) => c.group === g) }));

  return (
    <div className="mt-6 grid gap-4 sm:mt-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <div className="min-w-0">
        <label className="block text-base font-semibold text-espresso lg:hidden">
          İşletmenin alanı
          <select
            value={slug}
            onChange={(e) => pick(e.target.value)}
            className="select-arrow mt-1.5 h-12 w-full rounded-xl border border-espresso/45 bg-white px-3.5 text-base font-normal text-espresso"
          >
            {byGroup.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.items.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.preview.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="space-y-4 max-lg:hidden">
          {byGroup.map((g) => (
            <div key={g.name} role="group" aria-label={g.name}>
              <p aria-hidden="true" className="text-sm font-semibold text-muted">{g.name}</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {g.items.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={c.slug === slug}
                    onClick={() => pick(c.slug)}
                    className="min-h-11 rounded-full border border-espresso/45 bg-white px-4 text-[0.9375rem] font-medium text-espresso transition-[transform,background-color,color] duration-150 hover:border-espresso active:scale-[.97] aria-pressed:border-espresso aria-pressed:bg-espresso aria-pressed:text-milk"
                  >
                    {c.preview.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Links current={current} className="mt-6 max-lg:hidden" />
      </div>

      <div className="min-w-0">
        {/* En uzun alanın yüksekliği: alan değişince sayfa zıplamasın. */}
        <div data-play className="min-h-[48.5rem] rounded-3xl bg-foam p-2 min-[24rem]:min-h-[45.5rem] sm:min-h-[43rem] sm:p-6 lg:min-h-[49.5rem] xl:min-h-[46.5rem]">
          <PanelFrame active="Ayarlar" label={`${current.preview.name} için kurulum ekranı`}>
            <SetupScreen data={current.preview} swap={changed} />
          </PanelFrame>
        </div>
        <Links current={current} className="mt-4 lg:hidden" />
      </div>
    </div>
  );
}

function Links({ current, className }: { current: SectorChoice; className: string }) {
  return (
    <div className={className}>
      <div className="flex flex-col items-start gap-x-6 gap-y-1 sm:flex-row sm:items-center">
        <ButtonLink href={`/sektorler/${current.slug}`} variant="secondary" size="lg" className="max-sm:w-full">
          {current.preview.name} listelerini gör
        </ButtonLink>
        <Link href="/sektorler" className="inline-flex min-h-11 items-center text-base font-semibold text-espresso underline underline-offset-4">
          Tüm sektörler
        </Link>
      </div>
    </div>
  );
}
