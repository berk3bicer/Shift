import { Check, CircleDashed } from "lucide-react";
import clsx from "clsx";
import { PRICING } from "@/lib/content";
import { CONTACT_EMAIL, PILOT_READY, REGISTER_URL } from "@/lib/config";
import { ButtonLink, Section, SectionHeading } from "@/components/ui";

// Fiyatlar: tek çerçeve, 4 sütun, 1px boşlukla (zemin çizgi rengi) ayrılır (ayrı kart/gölge yok).
// Önerilen sütun espresso. `hideHeader`: /fiyatlar kendi başlığını taşıyorsa gizlenir.
// Enterprise düğmesi: pilot formu hazırsa /#pilot, değilse e-posta; iletişim yoksa kayıt
// (etiket de buna göre: gidilemeyen yere "Bize yaz" denmez).
const ENTERPRISE_HREF = PILOT_READY ? "/#pilot" : CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}` : REGISTER_URL;
const ENTERPRISE_LABEL = PILOT_READY || CONTACT_EMAIL ? "Bize yaz" : "Ücretsiz başla";

// Henüz yayında olmayan kalemler: dürüstlük için tik yerine kesikli halka + "yakında".
// Bir modül yayına girince buradan çıkar.
const NOT_LIVE = new Set(["Stok", "Tedarik", "Mesajlaşma", "Hijyen", "İK", "Entegrasyonlar", "AI"]);
const isLive = (item: string) => !NOT_LIVE.has(item.replace(/^\+\s*/, ""));

export default function Pricing({ hideHeader = false, suggested }: { hideHeader?: boolean; suggested?: string }) {
  return (
    <Section id="fiyatlar" className={hideHeader ? "pt-0!" : undefined}>
      {hideHeader && <h2 className="sr-only">Paketler</h2>}
      {!hideHeader && (
        <SectionHeading
          title="Kafen büyüdükçe büyüyen fiyat"
          lead="Şube başına, aylık. Gizli ücret ve zorunlu üst paket yok; ihtiyacın kadar modülle başla."
        />
      )}

      <div
        className={clsx(
          "grid gap-3 md:grid-cols-2 lg:grid-cols-4",
          !hideHeader && "mt-14",
        )}
      >
        {PRICING.map((plan) => {
          const dark = plan.highlighted;
          const enterprise = plan.price === "Özel";
          return (
            <div
              key={plan.name}
              className={clsx(
                "lift relative flex flex-col overflow-clip rounded-[1.75rem] p-7 sm:p-8",
                dark ? "bg-night text-milk" : "bg-foam text-espresso",
                suggested === plan.name && "ring-4 ring-crema",
              )}
            >
              {suggested === plan.name && (
                <>
                  <p className="mb-3 self-start rounded-full bg-crema px-3 py-1 text-sm font-semibold text-espresso">Ekibine uyan</p>
                </>
              )}
              <h3 className="font-display text-h3">{plan.name}</h3>
              <p className={clsx("mt-1 text-sm", dark ? "text-foam-ink" : "text-muted")}>{plan.users}</p>

              <div className="mt-6 flex items-baseline gap-1.5">
                {enterprise ? (
                  <span className="font-display text-5xl font-bold tracking-[-0.03em]">Özel</span>
                ) : (
                  <>
                    <span className="font-display text-5xl font-bold tabular-nums tracking-[-0.03em]">{plan.price}</span>
                    <span className={clsx("text-sm font-medium", dark ? "text-foam-ink" : "text-muted")}>TL/ay</span>
                  </>
                )}
              </div>

              <ul className={clsx("mt-7 flex-1 space-y-3 border-t pt-6", dark ? "border-espresso-line" : "border-line")}>
                {plan.scope.map((s) => {
                  const live = isLive(s);
                  const Icon = live ? Check : CircleDashed;
                  return (
                    <li
                      key={s}
                      className={clsx(
                        "flex items-start gap-2.5 text-[0.9375rem]",
                        !live && (dark ? "text-foam-ink" : "text-muted"),
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        size={16}
                        strokeWidth={live ? 2.5 : 2}
                        className={clsx("mt-1 shrink-0", live ? (dark ? "text-crema" : "text-espresso") : "opacity-70")}
                      />
                      <span>
                        {s}
                        {!live && <span className="ml-1.5 text-xs">yakında</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <ButtonLink
                href={enterprise ? ENTERPRISE_HREF : REGISTER_URL}
                variant={dark ? "on-dark" : "secondary"}
                size="md"
                className="mt-8 w-full"
              >
                {enterprise ? ENTERPRISE_LABEL : "Ücretsiz başla"}
              </ButtonLink>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
