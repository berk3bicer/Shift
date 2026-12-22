// Telefon bağlantıları. Numara yazıldığı gibi saklanır; bağlantı için rakamlara indirilir.

/** Boş ya da aranabilir numara. API'deki PhoneNumbers kuralıyla aynı. */
export const isPhone = (phone: string) =>
  !phone.trim() || (/^[\d +()-]{1,25}$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, "")));

/** "0532 123 45 67" → "905321234567" (ülke kodlu, artısız). */
function international(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `90${digits.slice(1)}`;
  return digits.length === 10 ? `90${digits}` : digits;
}

export const telHref = (phone: string) => `tel:+${international(phone)}`;

/** WhatsApp yalnız cep telefonunda çalışır; Türkiye'deki sabit hat için null. */
export function whatsappHref(phone: string): string | null {
  const n = international(phone);
  return n.startsWith("90") && !n.startsWith("905") ? null : `https://wa.me/${n}`;
}
