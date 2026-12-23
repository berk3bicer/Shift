import type { NextConfig } from "next";

// Pazarlama sitesi: saf statik/SSG, PWA/SW/auth/proxy YOK (app'ten fiziksel olarak ayrı).
// Sayfa başka bir sitenin çerçevesinde açılamaz (görünmez çerçeveyle tıklatma), dosya türü tahmin edilmez.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Yalnız canlıda: geliştirme sunucusu http ile açılır.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default nextConfig;
