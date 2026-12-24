import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import Rise from "@/components/cine/Rise";
import { SITE_URL } from "@/lib/config";
import "./globals.css";

// Tasarım v3 (TASARIM.md): başlıklar Bricolage Grotesque, gövde + ürün ekranları Inter
// (panel de Inter — mockup'lar gerçek ürünle aynı sesi verir). Değişkenler <html>'de.
const bricolage = Bricolage_Grotesque({
  variable: "--ff-bricolage",
  subsets: ["latin", "latin-ext"], // latin-ext = Türkçe ş/ğ/ı/İ
  axes: ["opsz"], // wdth kullanılmıyor; her eksen telefonda inen dosyayı büyütür
  display: "swap",
});

const inter = Inter({
  variable: "--ff-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Shiftle — Kafe & Restoran Operasyonunu Dijitalleştir",
  description:
    "Vardiya, görev, giriş-çıkış, kontrol listesi ve duyuru tek panelde. Kafe ve restoranlar için Türkçe operasyon yazılımı; fazla mesai İş Kanunu'na göre hesaplanır.",
  keywords: [
    "kafe vardiya programı",
    "restoran personel yönetimi",
    "vardiya planlama",
    "kafe operasyon yazılımı",
    "puantaj",
    "giriş çıkış takibi",
  ],
  // "./" her sayfada o sayfanın kendi adresine döner (www, ?utm_… gibi kopyalar tek adreste toplanır).
  alternates: { canonical: "./" },
  // Başlık ve açıklama yazılmaz: paylaşımda her sayfanın kendi başlığı görünsün.
  openGraph: { siteName: "Shiftle", locale: "tr_TR", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={`${bricolage.variable} ${inter.variable}`}>
      <body>
        <Nav />
        {/* "İçeriğe atla" hedefi: odak buraya gelir, sonraki Tab sayfa içeriğinden devam eder. */}
        <span id="icerik" tabIndex={-1} className="block outline-none" />
        {children}
        <Footer />
        <Rise />
      </body>
    </html>
  );
}
