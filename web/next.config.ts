import type { NextConfig } from "next";

// Sayfa başka bir sitenin çerçevesinde açılamaz (görünmez çerçeveyle tıklatma), dosya türü tahmin edilmez.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  // Yalnız canlıda: geliştirme sunucusu http ile açılır.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // Geliştirme göstergesi sağ altta: sol alttaki kenar menü kullanıcı satırını örtmesin.
  devIndicators: { position: "bottom-right" },
  // Yalnız geliştirme sunucusu: aynı Wi-Fi'daki telefondan (http://192.168.x.x:3000) deneme için.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
