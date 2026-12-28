import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./lib/csp";

// Sayfa başka bir sitenin çerçevesinde açılamaz (görünmez çerçeveyle tıklatma), dosya türü tahmin edilmez.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  // Yalnız canlıda: geliştirme sunucusu http ile açılır.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    // Sayfaların içerik kuralı istek başına üretilir (proxy.ts); buradakiler proxy'den geçmeyenler.
    // Belge dosyası hariç: onun kuralını API türüne göre verir; bu satır eklenirse PDF görüntüleyici açılmaz.
    { source: "/api/:path((?!proxy/api/documents/files/).*)", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] },
    { source: "/offline", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy(null) }] },
  ],
  poweredByHeader: false,
  // Kullanılmıyor; açık kalsa dışarıdan istenen her boyut için sunucu resim küçültürdü.
  images: { unoptimized: true },
  // Geliştirme göstergesi sağ altta: sol alttaki kenar menü kullanıcı satırını örtmesin.
  devIndicators: { position: "bottom-right" },
  // Yalnız geliştirme sunucusu: aynı Wi-Fi'daki telefondan (http://192.168.x.x:3000) deneme için.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
