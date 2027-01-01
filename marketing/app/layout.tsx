import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import Nav from "@/components/Nav";
import { GROUPS, SECTORS } from "@/lib/sectors";
import Footer from "@/components/Footer";
import Rise from "@/components/cine/Rise";
import { SITE_URL } from "@/lib/config";
import { pageMeta } from "@/lib/seo";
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
  ...pageMeta({
    title: "Shiftle: Vardiyalı ekipler için personel yönetimi",
    description:
      "Haftalık vardiyayı planla, ekibin giriş ve çıkış saatlerini gör, açılış ve kapanış görevlerini takip et. Vardiyayla çalışan işletmeler için Türkçe ekip yönetimi programı.",
    path: "/",
  }),
  keywords: [
    "vardiya programı",
    "personel yönetim programı",
    "vardiya planlama",
    "İK programı",
    "puantaj",
    "giriş çıkış takibi",
  ],
  // "./" her sayfada o sayfanın kendi adresine döner (www, ?utm_… gibi kopyalar tek adreste toplanır).
  // Sayfalar kendi adresini, başlığını ve paylaşım kartını lib/seo.ts ile yazar.
  alternates: { canonical: "./" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

const SECTOR_GROUPS = GROUPS.map((name, g) => ({
  name,
  items: SECTORS.filter((s) => s.group === g).map(({ slug, name, lists, scene }) => ({
    slug,
    name,
    list: lists[scene.list].name,
    items: lists[scene.list].items.slice(0, 3).map((i) => i.text),
  })),
}));

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={`${bricolage.variable} ${inter.variable}`}>
      <body>
        <Nav sectorGroups={SECTOR_GROUPS} />
        {/* "İçeriğe atla" hedefi: odak buraya gelir, sonraki Tab sayfa içeriğinden devam eder. */}
        <span id="icerik" tabIndex={-1} className="block outline-none" />
        {children}
        <Footer />
        <Rise />
      </body>
    </html>
  );
}
