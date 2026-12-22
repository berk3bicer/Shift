import { MessageCircle, Phone } from "lucide-react";
import { buttonStyles } from "@/components/ui";
import { telHref, whatsappHref } from "@/lib/phone";

/** `compact`: yalnız ikon (liste ve kartlarda). */
export function PhoneLinks({ phone, name, compact = false }: { phone: string; name: string; compact?: boolean }) {
  const whatsapp = whatsappHref(phone);
  const style = buttonStyles({ variant: "secondary", size: "sm", iconOnly: compact });
  return (
    <>
      <a href={telHref(phone)} aria-label={`${name}: ara`} title="Ara" className={style}>
        <Phone aria-hidden="true" />
        {!compact && "Ara"}
      </a>
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`${name}: WhatsApp'tan yaz`} title="WhatsApp" className={style}>
          <MessageCircle aria-hidden="true" />
          {!compact && "WhatsApp"}
        </a>
      )}
    </>
  );
}
