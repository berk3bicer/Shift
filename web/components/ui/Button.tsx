import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

// Tek buton sistemi. Varyant = anlam:
//  primary     → sayfanın ana eylemi (espresso). Bir ekranda tek olsun.
//  secondary   → ikincil eylem (beyaz + kenar).
//  ghost       → araç çubuğu / satır içi hafif eylem.
//  danger      → geri dönüşü zor eylem, onay penceresinde (dolu kırmızı).
//  danger-soft → listede yıkıcı eylem tetikleyicisi (kırmızı metin, sakin zemin).
//  success     → olumlu tamamlama (Giriş yap / Onayla gibi yeşil anlamı olanlar).
// NOT: `type` varsayılanı yok (HTML davranışı) — form içinde submit istiyorsan type="submit",
// istemiyorsan type="button" yaz.
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-soft" | "success";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "group/btn relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium " +
  "transition-[background-color,border-color,color,box-shadow,opacity,scale] duration-150 ease-out " +
  // Basma geri bildirimi (emil-design-eng): 0.97, hızlı; reduced-motion'da yok.
  "active:scale-[0.97] motion-reduce:active:scale-100 " +
  "[&_svg]:shrink-0 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary shadow-xs hover:bg-primary-hover",
  secondary: "border border-line-strong bg-surface text-ink shadow-xs hover:border-line-hover hover:bg-subtle",
  ghost: "text-muted hover:bg-ink/[0.05] hover:text-ink",
  danger: "bg-danger text-white shadow-xs hover:bg-danger-hover",
  "danger-soft":
    "border border-line-strong bg-surface text-danger shadow-xs hover:border-danger/30 hover:bg-danger-soft",
  success: "bg-success text-white shadow-xs hover:bg-success-hover",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-10 sm:h-8 px-3 text-[13px] [&_svg]:size-3.5",
  md: "h-9 px-3.5 text-sm [&_svg]:size-4",
  lg: "h-11 px-5 text-[15px] [&_svg]:size-[18px]",
};

const ICON_SIZES: Record<ButtonSize, string> = {
  // Telefonda dokunma hedefi en az 40px (TASARIM.md §7).
  sm: "size-10 sm:size-8 [&_svg]:size-4",
  md: "size-10 sm:size-9 [&_svg]:size-[18px]",
  lg: "size-11 [&_svg]:size-5",
};

type StyleOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  fullWidth?: boolean;
  className?: string;
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  iconOnly = false,
  fullWidth = false,
  className,
}: StyleOptions = {}): string {
  return cn(
    BASE,
    VARIANTS[variant],
    iconOnly ? ICON_SIZES[size] : SIZES[size],
    fullWidth && "w-full",
    className,
  );
}

type OwnProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Yalnız ikon içeren kare buton — erişilebilir ad için IconButton'ı tercih et. */
  iconOnly?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** true iken buton kilitlenir ve sol ikon yerine dönen gösterge çıkar. */
  loading?: boolean;
};

export type ButtonProps = ComponentProps<"button"> & OwnProps;

export function Button({
  variant,
  size,
  iconOnly,
  fullWidth,
  leftIcon,
  rightIcon,
  loading = false,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  const spinner = <LoaderCircle className="animate-spin" aria-hidden="true" />;
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, iconOnly, fullWidth, className })}
      {...props}
    >
      {iconOnly ? (
        loading ? spinner : children
      ) : (
        <>
          {loading ? spinner : leftIcon}
          {children}
          {!loading && rightIcon && <RightIcon>{rightIcon}</RightIcon>}
        </>
      )}
    </button>
  );
}

export type ButtonLinkProps = ComponentProps<typeof Link> & Omit<OwnProps, "loading">;

/** Buton görünümlü bağlantı (next/link). */
export function ButtonLink({
  variant,
  size,
  iconOnly,
  fullWidth,
  leftIcon,
  rightIcon,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonStyles({ variant, size, iconOnly, fullWidth, className })} {...props}>
      {leftIcon}
      {children}
      {rightIcon && <RightIcon>{rightIcon}</RightIcon>}
    </Link>
  );
}

/** Sağ ikon (çoğunlukla ok): hover'da 2px ilerler — "buraya gider" hissi. */
function RightIcon({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex transition-transform duration-200 ease-[var(--ease-out)] group-hover/btn:translate-x-0.5 motion-reduce:transition-none">
      {children}
    </span>
  );
}

export type IconButtonProps = Omit<ButtonProps, "iconOnly" | "leftIcon" | "rightIcon"> & {
  /** Ekran okuyucu adı + tooltip. Zorunlu: ikon tek başına anlam taşımaz. */
  label: string;
};

/** Kare ikon butonu (varsayılan ghost). */
export function IconButton({ label, variant = "ghost", size = "md", ...props }: IconButtonProps) {
  return <Button variant={variant} size={size} iconOnly aria-label={label} title={label} {...props} />;
}
