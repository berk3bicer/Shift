import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { REGISTER_URL } from "@/lib/config";
import { ButtonLink, Container } from "./ui";
import { PanelFrame, ScheduleScreen } from "./product";

// Kahraman: sola hizalı başlık bloğu + foam masa üstünde canlı haftalık çizelge minyatürü.
// Tek seferlik giriş koreografisi: başlık → açıklama → düğmeler → çerçeve (.anim-enter), ardından
// vardiya kartları güne güne yerine oturur (.anim-slot, saf CSS,
// SSR'da statik sınıf, hydration güvenli; reduced-motion CSS'te kapalı).
export default function Hero() {
  return (
    <section id="top" className="relative bg-milk">
      <Container className="pb-12 pt-28 sm:pb-16 sm:pt-36">
        <h1 style={{ "--d": "0ms" } as CSSProperties} className="anim-enter max-w-[18ch] font-display text-display text-espresso sm:max-w-[20ch]">
          Kafeni WhatsApp grubundan değil, tek bir panelden yönet.
        </h1>
        <p style={{ "--d": "90ms" } as CSSProperties} className="anim-enter mt-6 max-w-[62ch] text-lead text-muted">
          Vardiya planı, açılış listeleri, giriş-çıkış ve ay sonu mesai hesabı aynı yerde. Ekibin telefonundan görür,
          sen tek ekrandan yönetirsin.
        </p>
        <div style={{ "--d": "170ms" } as CSSProperties} className="anim-enter mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={REGISTER_URL} variant="primary" size="lg">
            Ücretsiz başla
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="#gun" variant="secondary" size="lg">
            Nasıl çalışır?
          </ButtonLink>
        </div>
        <p style={{ "--d": "230ms" } as CSSProperties} className="anim-enter mt-4 text-sm text-muted">10 dakikada kurulum. Fazla mesai İş Kanunu&apos;na göre hesaplanır.</p>
      </Container>

      {/* Foam masa: alt kenarı bir sonraki bölüme hafifçe girer */}
      <div className="relative z-10 bg-foam pt-8 sm:pt-12">
        <Container>
          <div style={{ "--d": "320ms" } as CSSProperties} className="anim-enter relative -mb-12">
            <PanelFrame active="Çizelge" label="Shiftle haftalık çizelge: vardiyalar gün ve saat dilimine göre dizili">
              <ScheduleScreen animate />
            </PanelFrame>
          </div>
        </Container>
      </div>
    </section>
  );
}
