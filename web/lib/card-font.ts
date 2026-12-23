import localFont from "next/font/local";

// Geist (SIL OFL, app/fonts/geist/OFL.txt): yalnız vardiya kartında. Dar sütunda tam ad ve
// tam saat Inter'den daha az yer tutar. Yedek yazı tipi ikinci dosyada tanımlı: birincide
// olsaydı ş, ğ, İ harfleri Arial'e düşerdi.
const geist = localFont({
  src: "../app/fonts/geist/geist-latin.woff2",
  weight: "100 900",
  variable: "--ff-geist",
  adjustFontFallback: false,
});
const geistExt = localFont({
  src: "../app/fonts/geist/geist-latin-ext.woff2",
  weight: "100 900",
  variable: "--ff-geist-ext",
});

/** Kartın kökünde kullanılır; içeride `font-card`. */
export const cardFont = `${geist.variable} ${geistExt.variable} font-card`;
