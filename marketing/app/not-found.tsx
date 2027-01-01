import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink, Container } from "@/components/ui";
import { LOGIN_URL } from "@/lib/config";

// Olmayan sayfanın asıl adresi de paylaşım adresi de yoktur; ana sayfanınkini miras almasın.
export const metadata: Metadata = { title: "Sayfa bulunamadı | Shiftle", description: null, alternates: { canonical: null }, openGraph: null, twitter: null };

// İlan tahtası: aranan sayfa yok, olanlar tahtada.
const MENU: [label: string, desc: string, href: string][] = [
  ["Modüller", "Panelde neler var", "/moduller"],
  ["Neden Shiftle", "Kâğıdın yerine", "/neden-shiftle"],
  ["Fiyat iste", "Kişi sayına göre", "/fiyatlar"],
  ["Ekip rehberi", "Ekip yönetimi üzerine", "/kaynaklar/ekip-rehberi"],
  ["Giriş yap", "Panelini aç", LOGIN_URL],
];

export default function NotFound() {
  return (
    <Container className="grid items-center gap-12 pb-20 pt-24 sm:pb-28 sm:pt-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16">
      <div>
        <h1 className="font-display text-display text-espresso">Bu sayfa çizelgede yok.</h1>
        <p className="mt-5 max-w-[44ch] text-lead text-muted">
          Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Aradığın belki yan listededir.
        </p>
        <ButtonLink href="/" size="lg" className="mt-8">
          Ana sayfaya dön
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      </div>

      <nav aria-label="Sitedeki sayfalar" className="rounded-3xl bg-espresso px-6 pb-4 pt-7 text-milk sm:px-9 sm:pb-6 sm:pt-9">
        <h2 className="font-display text-h2">Buradakiler</h2>
        <ul className="mt-4 divide-y divide-espresso-line">
          {MENU.map(([label, desc, href]) => (
            <li key={href} className="border-espresso-line">
              <Link href={href} className="group flex min-h-16 flex-wrap items-baseline justify-between gap-x-6 py-4">
                <span className="text-lg font-semibold decoration-crema decoration-2 underline-offset-[6px] group-hover:underline">
                  {label}
                </span>
                <span className="text-[0.9375rem] text-foam-ink">{desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Container>
  );
}
