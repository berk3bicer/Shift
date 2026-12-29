"use client";

import { KVKK_STATEMENT, TERMS_STATEMENT } from "@/lib/kvkk";
import { KVKK_DOC, TERMS_DOC } from "@/lib/legal-content";
import LegalConsent from "@/components/legal/LegalConsent";

type Props = { checked: boolean; onChange: (checked: boolean) => void };

// Kayıt ve davet kutuları: metin pencerede açılır ve sonuna kadar kaydırılmadan kutu işaretlenemez.
// İşaretlenen sürüm sunucuya kaydedilir. Aydınlatma için yalnız "okudum ve anladım" denir (Kurul 2026/347).
export function KvkkCheck(props: Props) {
  return <LegalConsent {...props} doc={KVKK_DOC} openLabel="Metni aç ve oku" statement={`KVKK Aydınlatma Metni${KVKK_STATEMENT}`} />;
}

/** Yalnız işletme sahibinin kaydında: hizmet ve veri işleme koşulları. */
export function TermsCheck(props: Props) {
  return <LegalConsent {...props} doc={TERMS_DOC} openLabel="Metni aç ve oku" statement={`Kullanım Koşulları${TERMS_STATEMENT}`} />;
}
