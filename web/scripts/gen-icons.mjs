// gen-icons.mjs — panel favicon + PWA rasterlerini tek kaynaktan üretir.
// Çalıştır (web/ içinden): npm i -D sharp && node scripts/gen-icons.mjs
//
// Kaynak: public/icon.svg = Shiftle marka işareti (ShiftleMark geometrisi ile birebir;
// pazarlama marketing/app/icon.svg ile aynı). Tek geometri → tutarlı favicon/PWA.
// Maskable (Android tam-kare, yuvarlak-kare DEĞİL) bu dosyada inline; bloklar merkezde
// güvenli bölgede kaldığı için daire/squircle kırpması onları kesmez.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// ICO kapsayıcısı: başlık + dizin + PNG dilimleri (tüm güncel tarayıcılar PNG'li ICO okur).
// Ayrı paket (to-ico) bakımsız ve açıklı bağımlılıklar getiriyordu; biçim bu kadar.
function toIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // tür: ikon
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map((png) => {
    const e = Buffer.alloc(16);
    e[0] = png.readUInt32BE(16) % 256; // genişlik (256 → 0)
    e[1] = png.readUInt32BE(20) % 256; // yükseklik
    e.writeUInt16LE(1, 4); // renk düzlemi
    e.writeUInt16LE(32, 6); // bit/piksel
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs]);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, ".."); // web/
const APP = join(ROOT, "app");
const PUBLIC = join(ROOT, "public");

const mainSvg = readFileSync(join(PUBLIC, "icon.svg"));

// Maskable: koyu zemin TÜM kanvasa (yuvarlak köşe yok); bloklar ana mark ile aynı geometri.
const maskableSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <rect width="96" height="96" fill="#2a2521"/>
  <rect x="24" y="22" width="32" height="12" rx="3" fill="#faf7f2"/>
  <rect x="60" y="22" width="12" height="12" rx="3" fill="#faf7f2" opacity="0.35"/>
  <rect x="24" y="42" width="12" height="12" rx="3" fill="#faf7f2" opacity="0.35"/>
  <rect x="40" y="42" width="32" height="12" rx="3" fill="#f59e0b"/>
  <rect x="24" y="62" width="32" height="12" rx="3" fill="#faf7f2"/>
  <rect x="60" y="62" width="12" height="12" rx="3" fill="#faf7f2" opacity="0.35"/>
</svg>`);

// Android durum çubuğu simgesi: telefon renkleri atar, yalnız saydamlığı kullanır → zeminsiz, tek renk.
const badgeSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 60 60">
  <g fill="#fff">
    <rect x="22" y="22" width="34" height="14" rx="3"/><rect x="60" y="22" width="14" height="14" rx="3" opacity="0.5"/>
    <rect x="22" y="41" width="14" height="14" rx="3" opacity="0.5"/><rect x="40" y="41" width="34" height="14" rx="3"/>
    <rect x="22" y="60" width="34" height="14" rx="3"/><rect x="60" y="60" width="14" height="14" rx="3" opacity="0.5"/>
  </g>
</svg>`);

// SVG'yi yüksek yoğunlukta rasterle → keskin küçük ikon (viewBox 96 birim, density px sağlar).
const raster = (svg, w, h = w, density = 512) =>
  sharp(svg, { density }).resize(w, h, { fit: "contain" }).png().toBuffer();

const write = (p, buf) => {
  writeFileSync(p, buf);
  console.log("  ✓", p.replace(ROOT + "/", ""));
};

console.log("gen-icons: rasterleniyor…");

// favicon.ico — 16/32/48 (Next app/favicon.ico'yu otomatik servis eder)
const ico16 = await raster(mainSvg, 16);
const ico32 = await raster(mainSvg, 32);
const ico48 = await raster(mainSvg, 48);
write(join(APP, "favicon.ico"), toIco([ico16, ico32, ico48]));

// PWA ikonları (manifest.ts bunlara bakar)
write(join(PUBLIC, "icon-192x192.png"), await raster(mainSvg, 192));
write(join(PUBLIC, "icon-badge-96x96.png"), await raster(badgeSvg, 96));
write(join(PUBLIC, "icon-512x512.png"), await raster(mainSvg, 512));

// Maskable (ayrı, full-bleed) — manifest maskable girişi buna işaret eder
write(join(PUBLIC, "icon-maskable-512.png"), await raster(maskableSvg, 512));

// iPhone ana ekran ikonu: iOS köşeyi kendi yuvarlar ve saydam köşeyi siyaha boyar → full-bleed
write(join(PUBLIC, "apple-touch-icon.png"), await raster(maskableSvg, 180));

console.log("gen-icons: tamam.");
