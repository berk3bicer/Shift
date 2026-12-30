import type { ReactNode } from "react";

/** Ayar bölümü: solda başlık ve açıklama, sağda form kartı. Bölümler ince çizgiyle ayrılır,
 *  dar ekranda başlık kartın üstüne gelir. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-section="" className="grid scroll-mt-20 gap-x-10 gap-y-3.5 border-t border-line pt-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:pt-8">
      <div className="lg:pt-1">
        <h2 className="text-heading text-ink">{title}</h2>
        {description && <p className="mt-1 text-[13px] leading-5 text-muted">{description}</p>}
      </div>
      <div data-section-body="" className="min-w-0">{children}</div>
    </section>
  );
}
