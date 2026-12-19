import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import clsx from "clsx";

// Pazarlama sitesinin ortak yapı taşları (TASARIM.md §4). Yalnız Müdür değiştirir.
// clsx çakışma çözmez: varsayılanı ezmek gerekirse Tailwind v4 "!" son eki (ör. "py-16!").

/** 1200px kap, yatay boşluk. */
export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={clsx("mx-auto w-full max-w-[1200px] px-5 sm:px-8", className)} {...props} />;
}

/** Sayfa bölümü: dikey ritim + kap. `bleed` = kap yok (tam genişlik içerik kendi kabını kurar). */
export function Section({
  className,
  children,
  bleed = false,
  ...props
}: ComponentProps<"section"> & { bleed?: boolean }) {
  return (
    <section className={clsx("py-20 sm:py-28", className)} {...props}>
      {bleed ? children : <Container>{children}</Container>}
    </section>
  );
}

/** Bölüm başlığı: H2 + açıklama, sola hizalı. Üstüne etiket/eyebrow KONMAZ. */
export function SectionHeading({
  title,
  lead,
  as: Tag = "h2",
  className,
  tone = "light",
}: {
  title: ReactNode;
  lead?: ReactNode;
  as?: "h1" | "h2";
  className?: string;
  /** "dark" = espresso bant üstünde */
  tone?: "light" | "dark";
}) {
  return (
    <div className={clsx("max-w-[44rem]", className)}>
      <Tag
        className={clsx(
          "font-display",
          Tag === "h1" ? "text-display" : "text-h2",
          tone === "dark" ? "text-milk" : "text-espresso",
        )}
      >
        {title}
      </Tag>
      {lead && (
        <p className={clsx("mt-5 max-w-[62ch] text-lead", tone === "dark" ? "text-foam-ink" : "text-muted")}>
          {lead}
        </p>
      )}
    </div>
  );
}

type Variant = "primary" | "secondary" | "on-dark" | "on-dark-secondary";
type Size = "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-espresso text-milk hover:bg-espresso-2",
  secondary: "bg-milk text-espresso ring-1 ring-inset ring-line-strong hover:bg-foam",
  "on-dark": "bg-milk text-espresso hover:bg-foam",
  "on-dark-secondary": "text-milk ring-1 ring-inset ring-espresso-line hover:bg-espresso-2",
};
const SIZES: Record<Size, string> = {
  md: "h-11 px-4 text-[0.9375rem] sm:h-10", // telefonda 44px dokunma alanı
  lg: "h-12 px-6 text-base",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return clsx(
    // Hover'da 1px adım, basınca 0.97 (emil-design-eng: basma geri bildirimi); ok ikonu hover'da 2px ilerler.
    "group/btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-[-0.01em] [&_svg]:size-[1.05em]",
    "transition-[background-color,color,box-shadow,translate,scale] duration-150 ease-[var(--ease-out)] hover:-translate-y-px active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100",
    "[&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:translate-x-0.5",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

/** Bağlantı görünümlü düğme. Harici (http) adreste düz <a> kullanır. */
export function ButtonLink({
  href,
  variant,
  size,
  className,
  children,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string; variant?: Variant; size?: Size }) {
  const cls = buttonClass({ variant, size, className });
  if (/^https?:\/\//.test(href) || href.startsWith("mailto:")) {
    return (
      <a href={href} className={cls} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} {...props}>
      {children}
    </Link>
  );
}
