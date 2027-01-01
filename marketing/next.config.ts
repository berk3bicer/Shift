import type { NextConfig } from "next";

// Pazarlama sitesi: saf statik/SSG, PWA/SW/auth/proxy YOK (app'ten fiziksel olarak ayrı).
// Sayfa başka bir sitenin çerçevesinde açılamaz (görünmez çerçeveyle tıklatma), dosya türü tahmin edilmez.
const dev = process.env.NODE_ENV === "development";
const securityHeaders = [
  // Site hiçbir dış adresten dosya almaz, veri göndermez. Sayfalar önceden üretildiği için Next'in kendi
  // satır içi betiğine izin verilir (panelde her istekte yeni anahtar var: web/lib/csp.ts); burada giriş yok, tek form fiyat isteme formudur.
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      `connect-src 'self'${dev ? " ws:" : ""}`,
      "object-src 'none'",
      "frame-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Yalnız canlıda: geliştirme sunucusu http ile açılır.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // Eski adresler canlıda paylaşılmış ve aramaya girmiş olabilir.
  redirects: async () => [
    { source: "/kaynaklar/kafe-rehberi", destination: "/kaynaklar/ekip-rehberi", permanent: true },
    { source: "/neden-shift", destination: "/neden-shiftle", permanent: true },
  ],
  poweredByHeader: false,
  // Kullanılmıyor; açık kalsa dışarıdan istenen her boyut için sunucu resim küçültürdü.
  images: { unoptimized: true },
};

export default nextConfig;
