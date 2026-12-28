import type { MetadataRoute } from "next";

// Web App Manifest (Next 16 native convention → /manifest.webmanifest). "Ana ekrana
// ekle" + standalone (adres çubuğu gizli) için gerekli. Staff mobil deneyiminin kabuğu.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", // kurulu uygulamanın kimliği; start_url değişse de aynı uygulama sayılır
    name: "Shiftle — Vardiya",
    short_name: "Shiftle",
    description: "Vardiyalı ekipler için personel ve operasyon uygulaması",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf8f5",
    theme_color: "#faf8f5",
    lang: "tr",
    icons: [
      { src: "/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Simgeye basılı tutunca (Android). Adresler role göre doğru ekrana gider: app/kisayol.
    shortcuts: [
      { name: "Giriş / Çıkış", url: "/kisayol/giris-cikis", icons: [{ src: "/icon-192x192.png", sizes: "192x192" }] },
      { name: "Vardiyalar", url: "/kisayol/vardiyalar", icons: [{ src: "/icon-192x192.png", sizes: "192x192" }] },
    ],
  };
}
