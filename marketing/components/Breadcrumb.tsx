import type { ReactNode } from "react";
import Link from "next/link";
import { breadcrumbLd, type Crumb } from "@/lib/seo";
import JsonLd from "./JsonLd";

/** Sayfanın yeri: üst sayfalar bağlantı, son adım bu sayfa. Arama motoruna da aynı yol verilir. */
export default function Breadcrumb({ crumbs, icon }: { crumbs: Crumb[]; icon?: ReactNode }) {
  return (
    <nav aria-label="Sayfa yolu" className="anim-enter">
      <JsonLd data={breadcrumbLd(crumbs)} />
      <ol className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.path} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {last ? (
                <span aria-current="page" className="flex min-h-11 items-center gap-2">
                  {icon}
                  {c.name}
                </span>
              ) : (
                <Link href={c.path} className="flex min-h-11 items-center underline decoration-1 underline-offset-4 hover:decoration-2">
                  {c.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
