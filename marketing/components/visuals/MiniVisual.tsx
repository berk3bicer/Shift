import clsx from "clsx";

// Modül kartlarındaki küçük görseller (dekoratif). Üst öğenin `group` hover/focus'una tepki verir.
const move = "transition-[translate,background-color,scale] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none";

export default function MiniVisual({ slug }: { slug: string }) {
  return (
    <div aria-hidden="true" className="flex h-32 items-center justify-center overflow-hidden rounded-xl bg-foam px-4">
      {slug === "vardiya" && (
        <div className="grid w-full max-w-56 grid-cols-5 gap-1.5">
          {["bg-pos-barista", "bg-pos-kasiyer", "bg-pos-komi", "bg-pos-mudur", "bg-pos-barista"].map((c, i) => (
            <div key={i} className="h-20 rounded-md bg-milk p-1">
              <div className={clsx("h-8 rounded", c, move, i === 1 && "group-hover:translate-y-10 group-focus-visible:translate-y-10", i !== 1 && i % 2 === 0 && "translate-y-4")} />
            </div>
          ))}
        </div>
      )}
      {slug === "gorev" && (
        <div className="w-full max-w-56 space-y-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2 rounded-md bg-milk p-2">
              <span className={clsx("size-4 rounded", move, i === 0 ? "bg-ok" : "border border-line-strong", i > 0 && "group-hover:bg-ok group-focus-visible:bg-ok")} />
              <span className="h-1.5 rounded-full bg-line-strong" style={{ width: `${70 - i * 14}%` }} />
            </div>
          ))}
        </div>
      )}
      {slug === "giris-cikis" && (
        <div className="w-full max-w-56">
          <p className="text-center font-display text-4xl font-bold tabular-nums text-espresso">08:02</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-milk">
            <div className={clsx("h-full origin-left scale-x-25 rounded-full bg-espresso group-hover:scale-x-100 group-focus-visible:scale-x-100", move)} />
          </div>
        </div>
      )}
      {slug === "vardiya-havuzu" && (
        <div className="flex w-full max-w-56 items-center justify-between">
          <span className="flex size-12 items-center justify-center rounded-full bg-milk font-semibold text-espresso">M</span>
          <span className="relative h-10 flex-1">
            <span className={clsx("absolute left-2 top-2 h-6 w-10 rounded-md bg-pos-kasiyer group-hover:translate-x-16 group-focus-visible:translate-x-16", move)} />
          </span>
          <span className="flex size-12 items-center justify-center rounded-full bg-milk font-semibold text-espresso">S</span>
        </div>
      )}
      {slug === "stok-tedarik" && (
        <div className="flex h-20 items-end gap-2 border-b-2 border-line-strong">
          {[14, 11, 4, 16, 9].map((h, i) => (
            <span key={i} className="flex h-16 w-7 items-end rounded-md border border-line-strong bg-milk p-0.5">
              <span className={clsx("w-full origin-bottom rounded", move, i === 2 ? "bg-crema" : "bg-line-strong group-hover:scale-y-75")} style={{ height: h * 3 }} />
            </span>
          ))}
        </div>
      )}
      {slug === "hijyen" && (
        <div className="relative h-24 w-16 rounded-lg border-2 border-line-strong bg-milk">
          {[28, 56].map((t) => (
            <span key={t} className="absolute inset-x-1 h-0.5 bg-line-strong" style={{ top: t }} />
          ))}
          <span className={clsx("absolute -inset-0.5 origin-left rounded-lg border-2 border-espresso bg-foam-2/80 group-hover:scale-x-25 group-focus-visible:scale-x-25", move)} />
        </div>
      )}
    </div>
  );
}
