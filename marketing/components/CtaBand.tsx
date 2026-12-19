import { ButtonLink, Container } from "@/components/ui";
import { LOGIN_URL, REGISTER_URL } from "@/lib/config";

// Kapanış bandı: sayfanın tek koyu bölgesi, Footer ile aynı espresso zeminde devam eder.
// `sub`, eski çağrılarla uyum için `lead`'in takma adı.
export default function CtaBand({
  title = "Bu haftanın çizelgesini bugün kur.",
  lead,
  sub,
}: {
  title?: string;
  lead?: string;
  sub?: string;
}) {
  const text = lead ?? sub ?? "İlk şubeni ve ekibini ekle; çizelge, görevler ve giriş-çıkış hemen çalışsın.";
  return (
    <section className="bg-espresso py-24 sm:py-32">
      <Container>
        <h2 className="font-display max-w-[20ch] text-h2 text-milk sm:text-[clamp(2.5rem,5vw,4rem)]">{title}</h2>
        <p className="mt-5 max-w-[56ch] text-lead text-foam-ink">{text}</p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={REGISTER_URL} variant="on-dark" size="lg">
            Ücretsiz başla
          </ButtonLink>
          <ButtonLink href={LOGIN_URL} variant="on-dark-secondary" size="lg">
            Giriş yap
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
