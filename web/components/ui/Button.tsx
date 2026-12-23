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
  "[&_svg]:shrink-0 disabled:pointer-events-none aria-disabled:pointer-events-none";

// Kapalı buton: koyu zemini yarı saydam göstermek çamurlu duruyor, onun yerine sakin gri.
// Yükleniyorsa (aria-busy) rengini korur.
const OFF_SOLID = "not-aria-busy:disabled:bg-ink/[0.06] not-aria-busy:disabled:text-faint not-aria-busy:disabled:shadow-none";
const OFF_OUTLINE = "not-aria-busy:disabled:border-line not-aria-busy:disabled:text-faint not-aria-busy:disabled:shadow-none";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: `bg-primary text-on-primary shadow-solid hover:bg-primary-hover ${OFF_SOLID}`,
  secondary: `border border-line-strong bg-surface text-ink shadow-xs hover:border-line-hover hover:bg-subtle ${OFF_OUTLINE}`,
  ghost: "text-muted hover:bg-ink/[0.05] hover:text-ink not-aria-busy:disabled:opacity-45",
  danger: `bg-danger text-white shadow-solid hover:bg-danger-hover ${OFF_SOLID}`,
  "danger-soft":
    `border border-line-strong bg-surface text-danger shadow-xs hover:border-danger/30 hover:bg-danger-soft ${OFF_OUTLINE}`,
  success: `bg-success text-white shadow-solid hover:bg-success-hover ${OFF_SOLID}`,
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-10 desk:h-8 text-[13px] [&_svg]:size-3.5",
  md: "h-10 desk:h-9 text-sm [&_svg]:size-4",
  lg: "h-11 text-[15px] [&_svg]:size-[18px]",
};

// Yan boşluk: ikonun bulunduğu taraf 2px dar, yazı gözle ortada dursun.
const PADS: Record<ButtonSize, { left: string; leftIcon: string; right: string; rightIcon: string }> = {
  sm: { left: "pl-3", leftIcon: "pl-2.5", right: "pr-3", rightIcon: "pr-2.5" },
  md: { left: "pl-3.5", leftIcon: "pl-3", right: "pr-3.5", rightIcon: "pr-3" },
  lg: { left: "pl-5", leftIcon: "pl-[18px]", right: "pr-5", rightIcon: "pr-[18px]" },
};

const ICON_SIZES: Record<ButtonSize, string> = {
  // Telefonda dokunma hedefi en az 40px (TASARIM.md §7).
  sm: "size-10 desk:size-8 [&_svg]:size-4",
  md: "size-10 desk:size-9 [&_svg]:size-[18px]",
  lg: "size-11 [&_svg]:size-5",
};

type StyleOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  fullWidth?: boolean;
  hasLeftIcon?: boolean;
  hasRightIcon?: boolean;
  className?: string;
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  iconOnly = false,
  fullWidth = false,
  hasLeftIcon = false,
  hasRightIcon = false,
  className,
}: StyleOptions = {}): string {
  const pad = PADS[size];
  return cn(
    BASE,
    VARIANTS[variant],
    iconOnly
      ? ICON_SIZES[size]
      : cn(SIZES[size], hasLeftIcon ? pad.leftIcon : pad.left, hasRightIcon ? pad.rightIcon : pad.right),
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
  // İkonsuz buton yüklenirken genişlemesin: gösterge, yazının yerine ortaya gelir.
  const overlay = loading && !leftIcon;
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, iconOnly, fullWidth, hasLeftIcon: !!leftIcon, hasRightIcon: !!rightIcon, className })}
      {...props}
    >
      {iconOnly ? (
        loading ? spinner : children
      ) : (
        <>
          {overlay && <span className="absolute inset-0 flex items-center justify-center">{spinner}</span>}
          {leftIcon && (loading ? spinner : leftIcon)}
          {overlay ? <span className="inline-flex items-center gap-2 opacity-0">{children}</span> : children}
          {rightIcon && <RightIcon hidden={loading}>{rightIcon}</RightIcon>}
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
    <Link
      className={buttonStyles({ variant, size, iconOnly, fullWidth, hasLeftIcon: !!leftIcon, hasRightIcon: !!rightIcon, className })}
      {...props}
    >
      {leftIcon}
      {children}
      {rightIcon && <RightIcon>{rightIcon}</RightIcon>}
    </Link>
  );
}

/** Sağ ikon (çoğunlukla ok): hover'da 2px ilerler — "buraya gider" hissi. */
function RightIcon({ hidden = false, children }: { hidden?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex transition-transform duration-200 ease-[var(--ease-out)] group-hover/btn:translate-x-0.5 motion-reduce:transition-none",
        hidden && "opacity-0",
      )}
    >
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
