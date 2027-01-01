import { formatTime, formatWeekdayShort } from "./date";
import { isLightTone, positionTone } from "./position-color";
import type { ScheduleGrid } from "./schedule-grid";
import type { ShiftDto } from "./types";

// Haftalık çizelgenin tek sayfalık görseli: duvara asmak ve gruba atmak için. Tuvale çizilir;
// önizleme, yazıcı ve paylaşım aynı görseli kullanır, tarayıcının baskı ayarlarından etkilenmez.
// Ücret, haftalık saat, müsaitlik ve izin yazmaz: bu görsel herkesin önünde durur.

const WIDTH = 1400;
const PAD = 32;
const SIDE = 224;
const HEAD = 84;
const DAY_ROW = 44;
const BAND = 32;
const CARD = 36;
const CARD_TALL = 52;
const GAP = 4;
const NAME_LINE = 21;
const MAX_PIXELS = 15_000_000; // iPhone tuvali 16 milyon noktada boş kalır

export interface SheetInput {
  title: string;
  period: string;
  stamp: string;
  /** Adın altında, göze çarpan tek satır: "Taslak içerir". */
  note?: string;
  days: string[];
  grid: ScheduleGrid;
  /** Kişinin kendi görevi: o gün başka görevdeyse karta görev adı yazılır. */
  homePosition: Map<string, string | null>;
}

interface Cell { shift: ShiftDto; label: string | null }

export async function drawScheduleSheet({ title, period, stamp, note, days, grid, homePosition }: SheetInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Görsel hazırlanamadı.");
  const family = getComputedStyle(document.body).fontFamily;
  const css = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => css.getPropertyValue(`--color-${name}`).trim() || fallback;
  const ink = token("ink", "#1c1917");
  const muted = token("muted", "#6b6258");
  const line = token("line", "#e7e2da");
  const subtle = token("subtle", "#f4f1ec");
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${family}`; };
  // Harfler (ş, ğ, İ) ayrı yazı tipi dosyasında olabilir; çizmeden önce hepsi insin.
  const sample = [title, period, stamp, note ?? "", ...grid.groups.flatMap((g) => [g.name, ...g.rows.map((r) => r.name)]), "Açık vardiyalar 0123456789:–"].join("");
  // Yalnız asıl yazı tipi istenir: listedeki yedek yüzler cihazda olmayan yerel fontu (Arial) arar ve
  // yükleme reddedilir (Arial'siz telefon ve bilgisayarlar). Font inmese de görsel yedekle çizilir.
  const primary = family.split(",")[0];
  await Promise.all([400, 500, 600].map((w) => document.fonts.load(`${w} 18px ${primary}`, sample).catch(() => [])));

  /** Tarayıcı yeni renk yazımını tanımazsa atama yok sayılır, yedek renk kalır. */
  const paint = (fallback: string, modern?: string) => {
    ctx.fillStyle = fallback;
    if (modern) ctx.fillStyle = modern;
  };
  const text = (value: string, x: number, y: number, align: CanvasTextAlign = "left") => {
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };
  const wrap = (value: string, max: number): string[] => {
    const lines: string[] = [];
    for (const word of value.split(/\s+/)) {
      const joined = lines.length > 0 ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length > 0 && ctx.measureText(joined).width <= max) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    return lines;
  };

  const inner = WIDTH - PAD * 2;
  const colWidth = (inner - SIDE) / days.length;
  const colX = (i: number) => PAD + SIDE + i * colWidth;

  // Satırların yüksekliği önce hesaplanır: uzun isim alta iner, aynı gün iki vardiya üst üste durur.
  font(500, 17);
  const cellHeight = (cells: Cell[]) => cells.reduce((h, c) => h + (c.label ? CARD_TALL : CARD) + GAP, GAP);
  const toRow = (name: string, byDay: Cell[][]) => {
    const lines = wrap(name, SIDE - 24);
    return { lines, byDay, height: Math.max(CARD + GAP * 2, lines.length * NAME_LINE + 10, ...byDay.map(cellHeight)) };
  };
  const hasOpen = days.some((d) => grid.open[d].length > 0);
  const openRow = hasOpen ? toRow("Açık vardiyalar", days.map((d) => grid.open[d].map((shift) => ({ shift, label: shift.positionName })))) : null;
  const groups = grid.groups.map((g) => ({
    name: g.name,
    tone: positionTone(g.color),
    rows: g.rows.map((r) => toRow(r.name, days.map((d) => r.byDay[d].map((shift) => {
      const home = homePosition.get(r.userId);
      return { shift, label: home && home !== shift.positionId ? shift.positionName : null };
    })))),
  }));
  const bodyHeight = (openRow?.height ?? 0) + groups.reduce((h, g) => h + BAND + g.rows.reduce((sum, r) => sum + r.height, 0), 0);
  const height = HEAD + DAY_ROW + bodyHeight + PAD;

  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  ctx.textBaseline = "middle";

  paint("#ffffff");
  ctx.fillRect(0, 0, WIDTH, height);

  paint(ink);
  font(600, 28);
  text(title, PAD, note ? 38 : 46);
  if (note) {
    paint(token("accent-ink", "#7c4a03"));
    font(600, 16);
    text(note, PAD, 64);
    paint(ink);
  }
  font(600, 24);
  text(period, WIDTH - PAD, 38, "right");
  paint(muted);
  font(400, 14);
  text(stamp, WIDTH - PAD, 64, "right");

  let y = HEAD;
  const rule = () => {
    paint(line);
    ctx.fillRect(PAD, y, inner, 1);
  };
  rule();
  days.forEach((d, i) => {
    const day = String(Number(d.slice(8, 10)));
    paint(ink);
    font(600, 20);
    text(day, colX(i) + 12, y + DAY_ROW / 2);
    const offset = ctx.measureText(day).width + 7;
    paint(muted);
    font(400, 16);
    text(formatWeekdayShort(d), colX(i) + 12 + offset, y + DAY_ROW / 2);
  });
  y += DAY_ROW;

  const drawCard = ({ shift, label }: Cell, x: number, top: number) => {
    const tone = positionTone(shift.positionColor);
    const h = label ? CARD_TALL : CARD;
    const open = !shift.userId;
    ctx.beginPath();
    ctx.roundRect(x, top, colWidth - GAP * 2, h, 7);
    if (open) {
      paint("#ffffff");
      ctx.fill();
      ctx.strokeStyle = tone;
      ctx.save();
      ctx.clip();
      ctx.lineWidth = 4; // yarısı kırpılır, çizgi kartın içinde kalır
      ctx.stroke();
      ctx.restore();
      paint(ink);
    } else {
      paint(tone, isLightTone(tone) ? undefined : `oklch(from ${tone} min(l, 0.5) c h)`);
      ctx.fill();
      paint(isLightTone(tone) ? ink : "#ffffff");
    }
    const time = `${formatTime(shift.startTime)}–${formatTime(shift.endTime)}`;
    font(600, 17);
    text(time, x + 10, label ? top + 18 : top + h / 2 + 1);
    if (label) {
      font(400, 14);
      text(fit(label, colWidth - GAP * 2 - 20), x + 10, top + 37);
    }
  };
  const fit = (value: string, max: number) => {
    if (ctx.measureText(value).width <= max) return value;
    let cut = value;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
    return `${cut}…`;
  };
  const drawRow = (row: ReturnType<typeof toRow>, background?: string) => {
    if (background) {
      paint(background);
      ctx.fillRect(PAD, y, inner, row.height);
    }
    rule();
    paint(line);
    for (let i = 0; i < days.length; i++) ctx.fillRect(colX(i), y, 1, row.height);
    paint(ink);
    font(500, 17);
    const first = y + row.height / 2 - ((row.lines.length - 1) * NAME_LINE) / 2 + 1;
    row.lines.forEach((l, i) => text(l, PAD + 12, first + i * NAME_LINE));
    row.byDay.forEach((cells, i) => {
      let top = y + GAP;
      for (const c of cells) {
        drawCard(c, colX(i) + GAP, top);
        top += (c.label ? CARD_TALL : CARD) + GAP;
      }
    });
    y += row.height;
  };

  if (openRow) drawRow(openRow, subtle);
  for (const g of groups) {
    paint(subtle, `color-mix(in oklab, ${g.tone} 18%, white)`);
    ctx.fillRect(PAD, y, inner, BAND);
    paint(ink, `color-mix(in oklab, ${g.tone} 55%, ${ink})`);
    font(600, 16);
    text(g.name, PAD + 12, y + BAND / 2 + 1);
    y += BAND;
    for (const row of g.rows) drawRow(row);
  }
  rule();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD + 0.5, HEAD + 0.5, inner - 1, y - HEAD);
  return canvas;
}
