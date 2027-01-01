import Link from "next/link";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { MODULE_PAGES } from "@/lib/modules";
import { LOGIN_URL, REGISTER_URL } from "@/lib/config";
import { LEGAL, LEGAL_READY } from "@/lib/legal";
import ShiftleMark from "@/components/ShiftleMark";
import Wordmark from "@/components/Wordmark";

// Footer: alışılmış düzen. Marka + kısa tanım, üç bağlantı sütunu, alt satır.
export default function Footer() {
  return (
    <footer className="stage px-2 pb-2 text-milk sm:px-3 sm:pb-3">
      <div className="rounded-[1.75rem] bg-night sm:rounded-[2.5rem]">
        <div className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-[1fr_2.4fr]">
            <div className="max-w-xs">
              <Link href="/" className="inline-flex min-h-11 items-center gap-2" aria-label="Shiftle ana sayfa">
                <ShiftleMark className="h-8 w-8" variant="onDark" />
                <Wordmark className="text-xl text-milk" />
              </Link>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-foam-ink">
                Vardiyayla çalışan ekibin için plan, görev ve mesai tek yerde.
              </p>
            </div>
            <nav aria-label="Alt menü" className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-4 sm:gap-8 [&>:first-child]:row-span-2 sm:[&>:first-child]:col-span-2 sm:[&>:first-child]:row-span-1">
              <Col wide title="Modüller" links={MODULE_PAGES.map((m) => [m.phase ? `${m.name} (planlanıyor)` : m.name, `/moduller/${m.slug}`])} />
              <Col
                title="Shiftle"
                links={[
                  ["Tüm modüller", "/moduller"],
                  ["Sektörler", "/sektorler"],
                  ["Neden Shiftle", "/neden-shiftle"],
                  ["Fiyat iste", "/fiyatlar"],
                  ["Ekip rehberi", "/kaynaklar/ekip-rehberi"],
                  ["Vardiya çizelgesi (Excel)", "/kaynaklar/vardiya-cizelgesi"],
                ]}
              />
              <Col
                title="Hesap"
                links={[
                  ["Giriş yap", LOGIN_URL],
                  ["Ücretsiz başla", REGISTER_URL],
                  ["KVKK aydınlatma metni", "/kvkk"],
                  ["Kullanım koşulları", "/kosullar"],
                ]}
              />
            </nav>
          </div>
          {/* 5651 yönetmeliği m.5: ad, yer, iletişim ve sunucu firması ana sayfada, "İletişim" başlığı altında durur.
              Görünen yalnız e-posta; gerisi bu başlığa basınca aynı yerde açılır. */}
          <address className="mt-8 grid items-start gap-x-6 min-[22rem]:grid-cols-[auto_1fr] border-t border-espresso-line pt-3 text-sm not-italic text-foam-ink sm:mt-12 sm:grid-cols-[auto_1fr_auto]">
            <span className="flex min-h-11 items-center whitespace-nowrap max-[22rem]:order-last">© {new Date().getFullYear()} Shiftle</span>
            {LEGAL.email && (
              <a href={`mailto:${LEGAL.email}`} className="flex min-h-11 items-center font-medium text-milk min-[22rem]:justify-self-end sm:order-last">
                <span className="link-draw">{LEGAL.email}</span>
              </a>
            )}
            {LEGAL_READY && (
              <details className="group min-[22rem]:max-sm:col-span-2">
                <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 transition-colors hover:text-milk [&::-webkit-details-marker]:hidden">
                  İletişim
                  <ChevronDown aria-hidden="true" className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <p className="pb-2 leading-relaxed">
                  {LEGAL.name}, {LEGAL.place}
                  <br />
                  Telefon: <a href={`tel:${LEGAL.phone.replace(/[^+\d]/g, "")}`} className="link-draw inline-block py-1.5">{LEGAL.phone}</a>
                  <br />
                  Sunucu: {LEGAL.host}
                </p>
              </details>
            )}
          </address>
        </div>
      </div>
    </footer>
  );
}

// `wide`: uzun liste geniş ekranda iki sütuna bölünür.
function Col({ title, links, wide = false }: { title: string; links: string[][]; wide?: boolean }) {
  return (
    <div>
      <h3 className="text-[0.9375rem] font-semibold text-milk">{title}</h3>
      <ul className={clsx("mt-2 sm:mt-4", wide ? "sm:columns-2 sm:gap-8 sm:[&>li]:break-inside-avoid sm:pointer-fine:[&>li]:pb-2.5" : "sm:pointer-fine:space-y-2.5")}>
        {links.map(([label, href]) => (
          <li key={href}>
            {/* Telefonda 44px dokunma alanı. */}
            <Link href={href} className="inline-flex min-h-11 items-center text-[0.9375rem] leading-snug text-foam-ink transition-colors hover:text-milk sm:pointer-fine:min-h-0">
              <span className="link-draw">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
