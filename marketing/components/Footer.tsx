import Link from "next/link";
import { MODULE_PAGES } from "@/lib/modules";
import ShiftleMark from "@/components/ShiftleMark";
import Wordmark from "@/components/Wordmark";

// Footer: kapanış bandının (CtaBand) devamı, aynı espresso zemin. Sola hizalı.
export default function Footer() {
  return (
    <footer className="border-t border-espresso-line bg-espresso text-milk">
      <div className="mx-auto w-full max-w-[1200px] px-5 pb-10 pt-16 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div className="max-w-xs">
            <Link href="/" className="inline-flex items-center gap-2" aria-label="Shiftle ana sayfa">
              <ShiftleMark className="h-8 w-8" variant="onDark" />
              <Wordmark className="text-xl text-milk" />
            </Link>
            <p className="mt-4 text-[0.9375rem] leading-relaxed text-foam-ink">
              Kafe ve restoran ekibin için vardiya, görev ve mesai tek yerde. Türkçe, İş Kanunu ve KVKK uyumlu.
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-3">
            <Col title="Ürün">
              {MODULE_PAGES.map((m) => (
                <FooterLink key={m.slug} href={`/moduller/${m.slug}`}>
                  {m.name}
                </FooterLink>
              ))}
            </Col>
            <Col title="Shiftle">
              <FooterLink href="/neden-shift">Neden Shiftle</FooterLink>
              <FooterLink href="/fiyatlar">Fiyatlar</FooterLink>
              <FooterLink href="/kaynaklar/kafe-rehberi">Kafe rehberi</FooterLink>
            </Col>
            <Col title="Yasal">
              <FooterLink href="/kvkk">KVKK aydınlatma metni</FooterLink>
            </Col>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-2 border-t border-espresso-line pt-6 text-sm text-foam-ink sm:flex-row sm:justify-between">
          <p>© 2026 Shiftle</p>
          <p>Verilerin Avrupa ve Türkiye veri merkezlerinde tutulur.</p>
        </div>
      </div>
    </footer>
  );
}

function Col({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[0.9375rem] font-semibold text-milk">{title}</h3>
      <ul className="mt-2 sm:mt-4 sm:space-y-2.5">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      {/* Telefonda 44px dokunma alanı (taste-skill tap-size); alt çizgi metnin altında çizilir. */}
      <Link
        href={href}
        className="inline-flex min-h-11 items-center text-[0.9375rem] text-foam-ink transition-colors hover:text-milk sm:min-h-0"
      >
        <span className="link-draw">{children}</span>
      </Link>
    </li>
  );
}
