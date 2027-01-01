import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

// Form kontrolleri — tek görünüm: beyaz zemin, sıcak kenar, odakta amber halka.
// Punto: mobilde 16px (iOS odakta sayfayı yakınlaştırmasın), sm+ ekranda 14px.
// Hata hali: aria-invalid="true" ver → kırmızı kenar (Field'ın error metniyle birlikte).
const CONTROL =
  "w-full rounded-lg border border-line-strong bg-surface text-base text-ink shadow-xs desk:text-sm " +
  "transition-[border-color,box-shadow] duration-150 placeholder:text-faint " +
  "hover:border-line-hover focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/20 " +
  "disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted disabled:shadow-none " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15";

export type ControlSize = "md" | "lg";

const HEIGHT: Record<ControlSize, string> = {
  md: "h-10 desk:h-9",
  lg: "h-11",
};

export type InputProps = ComponentProps<"input"> & {
  /** md = 36px (masaüstü formları), lg = 44px (mobil / giriş ekranları) */
  controlSize?: ControlSize;
};

// iPhone'da boş kalınca hiçbir şey yazmayan türler (ipucu: globals.css → input[data-empty]).
const PICKERS = ["date", "time", "month", "datetime-local"];

/** Metin, e-posta, şifre, sayı, tarih, saat girişleri. Checkbox için <Checkbox>. */
export function Input({ className, controlSize = "md", ...props }: InputProps) {
  const empty = props.value === "" && PICKERS.includes(props.type ?? "");
  return <input data-empty={empty ? "" : undefined} className={cn(CONTROL, HEIGHT[controlSize], "px-3", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(CONTROL, "min-h-[88px] resize-y px-3 py-2 leading-relaxed", className)}
      {...props}
    />
  );
}

export type SelectProps = ComponentProps<"select"> & {
  controlSize?: ControlSize;
  /** Dış sarmalayıcıya (genişlik vb.) — ör. "w-48". className select'in kendisine gider. */
  wrapperClassName?: string;
};

/** Native select + özel ok ikonu (erişilebilirlik ve mobil seçici korunur). */
export function Select({
  className,
  wrapperClassName,
  controlSize = "md",
  children,
  ...props
}: SelectProps) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <select
        className={cn(CONTROL, HEIGHT[controlSize], "cursor-pointer appearance-none pl-3 pr-9", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-faint"
      />
    </div>
  );
}

/** Native checkbox (görünümü özel): kutu espresso ile dolar, tik çizilerek gelir
 *  (globals.css → .ui-check). Etiketi <label> ile sar; className dış kutuya uygulanır. */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cn("ui-check", className)}>
      <input type="checkbox" {...props} />
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2.5 6.2 4.9 8.6 9.5 3.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
