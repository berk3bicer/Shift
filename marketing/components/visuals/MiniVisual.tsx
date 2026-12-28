import clsx from "clsx";
import { Face } from "@/components/product/PulseScreen";

// Modül kartlarındaki küçük görseller (dekoratif). Üst öğenin `group` hover/focus'una tepki verir.
const move = "transition-[translate,background-color,scale] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none";

export default function MiniVisual({ slug }: { slug: string }) {
  return (
    <div aria-hidden="true" className="flex h-24 items-center justify-center overflow-hidden rounded-xl bg-foam sm:h-32 sm:px-4">
      {/* Telefonda kartlar iki sütun: çizim aynı kalır, bütün olarak küçülür. */}
      <div className="flex w-56 shrink-0 items-center justify-center max-sm:scale-[0.58] max-[22rem]:scale-[0.46]">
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
      {slug === "ay-sonu" && (
        <div className="w-full max-w-56 space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={clsx("flex h-9 items-center justify-center rounded-md", move, i < 3 ? "bg-ok" : "border border-line-strong bg-milk group-hover:bg-ok group-focus-visible:bg-ok")}>
                <span className="h-3 w-1.5 -translate-y-px rotate-45 border-b-2 border-r-2 border-milk" />
              </span>
            ))}
          </div>
          <p className="rounded-md bg-milk py-2 text-center font-display text-2xl font-bold tabular-nums text-espresso">₺37.140</p>
        </div>
      )}
      {slug === "izin" && (
        <div className="grid w-full max-w-56 grid-cols-7 gap-1">
          {[14, 15, 16, 17, 18, 19, 20].map((n, i) => (
            <span key={n} className={clsx("flex h-16 items-center justify-center rounded-md text-xs font-semibold tabular-nums text-espresso", move, i === 6 ? "border border-dashed border-line-strong" : i < 2 ? "bg-crema" : "bg-milk group-hover:bg-crema group-focus-visible:bg-crema")}>
              {n}
            </span>
          ))}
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
      {slug === "egitim-beceri" && (
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1].map((v, i) => (
            <span key={i} className={clsx("flex size-7 items-center justify-center rounded-md", move, v ? "bg-ok" : "border border-line-strong bg-milk group-hover:bg-ok group-focus-visible:bg-ok")}>
              <span className="h-2.5 w-1.5 -translate-y-px rotate-45 border-b-2 border-r-2 border-milk" />
            </span>
          ))}
        </div>
      )}
      {slug === "belge-takibi" && (
        <div className="relative h-24 w-20 rounded-lg border border-line-strong bg-milk p-3">
          {[80, 60, 70].map((w, i) => <span key={i} className="mb-2 block h-1.5 rounded-full bg-line-strong" style={{ width: `${w}%` }} />)}
          <span className={clsx("absolute -bottom-2 -right-3 flex size-11 items-center justify-center rounded-full bg-crema group-hover:scale-125 group-focus-visible:scale-125", move)}>
            <span className="h-4 w-2 -translate-y-0.5 rotate-45 border-b-[3px] border-r-[3px] border-espresso" />
          </span>
        </div>
      )}
      {slug === "nabiz-takdir" && (
        <div className="flex items-end gap-2">
          {[2, 4, 3, 5].map((s, i) => (
            <span key={i} className={clsx("flex size-12 items-center justify-center rounded-full bg-milk", move, i === 3 && "group-hover:-translate-y-3 group-focus-visible:-translate-y-3")}>
              <Face score={s} className="size-7" />
            </span>
          ))}
        </div>
      )}
      {slug === "raporlar" && (
        <div className="w-full max-w-56 space-y-2">
          {([["bg-pos-barista", 92], ["bg-pos-kasiyer", 74], ["bg-pos-komi", 84], ["bg-pos-mudur", 58]] as const).map(([c, w], i) => (
            <span key={c} className="flex h-4 gap-0.5" style={{ width: `${w}%` }}>
              <span className={clsx("h-full flex-1 origin-left rounded-l", c, move, i !== 0 && "rounded-r")} />
              {i === 0 && <span className={clsx("h-full w-5 origin-left rounded-r bg-espresso group-hover:scale-x-150 group-focus-visible:scale-x-150", move)} />}
            </span>
          ))}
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
    </div>
  );
}
