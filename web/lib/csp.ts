// İçerik güvenlik kuralı: sayfada yalnız o istek için üretilen anahtarı (nonce) taşıyan betik çalışır.
// Bir metin alanından sayfaya betik sızsa bile tarayıcı onu çalıştırmaz, dışarı da veri gönderemez.
// proxy.ts her sayfaya ekler. Sayfalar bu yüzden istek anında üretilir (app/layout.tsx connection()):
// önceden üretilmiş sayfanın betiklerinde anahtar olmaz, hiçbiri çalışmaz.
// Fotoğraflar canlıda aynı adresten gelir (Caddyfile); başka bir depoya taşınırsa img-src ve connect-src'ye eklenir.
export function contentSecurityPolicy(nonce: string | null, dev = process.env.NODE_ENV === "development"): string {
  // /offline proxy'den geçmez ve cihazda saklanır: anahtarı olamaz, içinde kullanıcı verisi de yok.
  const scripts = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src 'self' ${scripts}${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${dev ? " http:" : ""}`,
    `connect-src 'self'${dev ? " http: ws:" : ""}`,
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
