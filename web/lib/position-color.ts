// Pozisyon renkleri: Pantone'un tekstil (TCX) kataloğundan ad ve kod, yanında ekran karşılığı.
// Ekran değerleri yaklaşıktır, basımda Pantone kartelası geçerlidir. Sıra: maviden mora renk çemberi, sonda nötrler.
export const POSITION_COLORS = [
  { name: "Classic Blue", code: "19-4052", hex: "#0f4c81" },
  { name: "Lichen Blue", code: "17-4032", hex: "#5d89b3" },
  { name: "Harbor Blue", code: "18-4728", hex: "#00656e" },
  { name: "Leprechaun", code: "18-6022", hex: "#378661" },
  { name: "Eden", code: "19-6050", hex: "#264e36" },
  { name: "Loden Frost", code: "17-0210", hex: "#788f74" },
  { name: "Cardamom Seed", code: "17-0529", hex: "#757331" },
  { name: "Mango Mojito", code: "15-0960", hex: "#d69c2f" },
  { name: "Rust", code: "18-1248", hex: "#b55a30" },
  { name: "Marsala", code: "18-1438", hex: "#955251" },
  { name: "Chili Pepper", code: "19-1557", hex: "#9b2335" },
  { name: "Fruit Dove", code: "17-1926", hex: "#ce5b78" },
  { name: "Magenta Purple", code: "19-2428", hex: "#6c244c" },
  { name: "Dahlia", code: "18-3324", hex: "#843e83" },
  { name: "Ultra Violet", code: "18-3838", hex: "#5f4b8b" },
  { name: "Very Peri", code: "17-3938", hex: "#6667ab" },
  { name: "Mocha Mousse", code: "17-1230", hex: "#a47864" },
  { name: "Toffee", code: "18-1031", hex: "#755139" },
  { name: "Sargasso Sea", code: "19-4031", hex: "#485167" },
  { name: "Ultimate Gray", code: "17-5104", hex: "#939597" },
] as const;

const PALETTE = new Set<string>(POSITION_COLORS.map((c) => c.hex));
const NEUTRAL = "#7e7365";

// Paletten önce kaydedilmiş ya da listeden toplu eklenmiş parlak renkler kayıtta durur,
// ekranda ton ailesinin palet rengine çevrilir.
const FAMILIES: { hue: number; hex: string }[] = [
  { hue: 5, hex: "#955251" },
  { hue: 24, hex: "#b55a30" },
  { hue: 42, hex: "#d69c2f" },
  { hue: 95, hex: "#757331" },
  { hue: 145, hex: "#378661" },
  { hue: 182, hex: "#00656e" },
  { hue: 217, hex: "#0f4c81" },
  { hue: 262, hex: "#5f4b8b" },
  { hue: 332, hex: "#ce5b78" },
];

export function positionTone(colorCode: string | null | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(colorCode ?? "");
  if (!m) return NEUTRAL;
  const exact = `#${m[1].toLowerCase()}`;
  if (PALETTE.has(exact)) return exact;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta < 0.18) return NEUTRAL; // gri tonları
  const raw = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = (raw * 60 + 360) % 360;
  const distance = (h: number) => Math.min(Math.abs(h - hue), 360 - Math.abs(h - hue));
  return FAMILIES.reduce((best, t) => (distance(t.hue) < distance(best.hue) ? t : best)).hex;
}

/** Hardal, gri gibi açık tonlar: üstünde beyaz yazı okunmaz, koyultulursa da rengi değişir. Yazı koyu olur. */
export function isLightTone(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.28;
}
