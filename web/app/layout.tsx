import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";
import PwaRegistrar from "@/components/PwaRegistrar";

// Tek yazı ailesi: Inter (Panel Yeniden Tasarım turu). Neden: yoğun veri ekranlarında
// (çizelge, puantaj, bordro) küçük puntoda en okunaklı arayüz fontlarından biri; tablo
// rakamları (tabular-nums) ve tam Türkçe glif seti (latin-ext: ş ğ ı İ ö ü ç) var.
// `opsz` ekseni: başlıklar büyüdükçe font kendi "display" kesimine geçer — ikinci bir
// başlık fontuna gerek kalmaz. Eski Jakarta + Plex Sans + Plex Mono üçlüsü kaldırıldı.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Shiftle",
  description: "Shiftle operasyon platformu",
  robots: { index: false, follow: false }, // panel arama sonuçlarında çıkmaz; aranan sayfa tanıtım sitesi
  // manifest link'ini Next, app/manifest.ts konvansiyonundan otomatik ekler.
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Shiftle" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#faf8f5",
  // Panel tek tema: açık. CSS'ten önce/bağımsız <meta name="color-scheme"> ile sabitlenir —
  // stil yüklemesi gecikse bile tarayıcı UA-dark'a düşüp siyah ekran göstermesin.
  colorScheme: "light",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection(); // sayfalar istek anında üretilir: betik anahtarı istekten gelir (lib/csp.ts)
  return (
    <html lang="tr" className={`${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
