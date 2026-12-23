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
    <section className={clsx("py-14 sm:py-28", className)} {...props}>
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
    <div className={clsx("max-w-[48rem]", className)}>
      <Tag
        className={clsx(
          "font-display",
          Tag === "h1" ? "text-display" : "text-[clamp(2.25rem,4.8vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.035em]",
          "break-words",
          tone === "dark" ? "text-milk" : "text-espresso",
        )}
      >
        {title}
      </Tag>
      {lead && (
        <p className={clsx("mt-4 max-w-[62ch] text-lead sm:mt-5", tone === "dark" ? "text-foam-ink" : "text-muted")}>
          {lead}
        </p>
      )}
    </div>
  );
}

type Variant = "primary" | "secondary" | "on-dark" | "on-dark-secondary";
type Size = "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  "on-dark": "btn-ondark",
  "on-dark-secondary": "btn-ghost",
};
const SIZES: Record<Size, string> = {
  md: "h-11 px-5 text-[0.9375rem]",
  lg: "h-14 px-7 text-base",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  // Renkler ve dolgu süpürmesi globals.css `.btn`: zemin alttan dolar, ok yukarı döner, basınca küçülür.
  return clsx(
    "btn group/btn inline-flex shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-full font-semibold tracking-[-0.01em] [&_svg]:size-[1.1em]",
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
