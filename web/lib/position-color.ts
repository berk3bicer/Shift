// Pozisyon renklerinin ekran tonu. Kayıtlı renk (parlak hazır tonlar) korunur, gösterimde
// renk ailesine en yakın, daha sakin bir tona çevrilir. Tonlar Pantone'un bilinen
// renklerinden esinlenen ekran yaklaşıklarıdır (basım eşleşmesi değil).
const TONES: { hue: number; hex: string }[] = [
  { hue: 8, hex: "#955251" }, // Marsala
  { hue: 20, hex: "#a47864" }, // Mocha Mousse
  { hue: 42, hex: "#b08434" }, // bal sarısı
  { hue: 100, hex: "#6f7f3f" }, // zeytin
  { hue: 145, hex: "#4f7d67" }, // adaçayı yeşili
  { hue: 185, hex: "#2f7276" }, // petrol
  { hue: 217, hex: "#0f4c81" }, // Classic Blue
  { hue: 265, hex: "#5f4b8b" }, // Ultra Violet
  { hue: 335, hex: "#8e4162" }, // mürdüm
];
/** Pozisyon rengi seçici: kayıt değeri hex; ekranda positionTone() ile aynı tona düşer. */
export const POSITION_SWATCHES = TONES.map((t) => t.hex);
const NEUTRAL = "#7e7365";

export function positionTone(colorCode: string | null | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(colorCode ?? "");
  if (!m) return NEUTRAL;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta < 0.18) return NEUTRAL; // gri tonları
  const raw = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = (raw * 60 + 360) % 360;
  const distance = (h: number) => Math.min(Math.abs(h - hue), 360 - Math.abs(h - hue));
  return TONES.reduce((best, t) => (distance(t.hue) < distance(best.hue) ? t : best)).hex;
}
