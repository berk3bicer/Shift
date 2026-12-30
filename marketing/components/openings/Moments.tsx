import type { ReactNode } from "react";
import clsx from "clsx";

/** Modül sayfasında ürün masasının altındaki kısa anlatımlar: her biri bir cümle ve o anın minyatürü. */
export default function Moments({ items }: { items: { title: string; text: string; piece: ReactNode }[] }) {
  return (
    <div className={clsx("grid gap-4", items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
      {items.map((m) => (
        <div key={m.title} data-play className="flex min-w-0 flex-col rounded-3xl bg-foam p-5 sm:p-7">
          <h3 className="font-display text-h3 text-espresso">{m.title}</h3>
          <p className="mt-2 max-w-[44ch] text-base text-muted">{m.text}</p>
          <div aria-hidden="true" className="my-auto flex justify-center pt-6 font-sans">
            <div className="w-full min-w-0 max-w-[26rem]">{m.piece}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
