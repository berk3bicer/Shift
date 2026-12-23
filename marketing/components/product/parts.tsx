import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";

// Ürün minyatürlerinin ortak küçük parçaları. Statik, sunucu-güvenli (hook/Date/random yok).
// Renkler gerçek panelin (web/app/globals.css) değerleriyle birebir: ink #1c1713, faint #7f756a,
// subtle #f5f2ee, sidebar #f4f1ec, canvas #faf8f5.

export type Position = "Barista" | "Garson" | "Kasiyer" | "Komi" | "Müdür";

const TONE: Record<Position, string> = {
  Barista: "#0f4c81",
  Garson: "#a43555",
  Kasiyer: "#227450",
  Komi: "#d69c2f",
  Müdür: "#5f4b8b",
};
export const POSITIONS = Object.keys(TONE) as Position[];

/** Öğeye pozisyonun rengini verir; bg-tone, bg-tone-soft ve text-tone-ink bunu okur. */
export const toneStyle = (pos: Position) => ({ "--tone": TONE[pos] }) as CSSProperties;

export const PEOPLE: Record<string, Position> = {
  "Elif Şahin": "Barista",
  "Emre Doğan": "Barista",
  "Ece Demirtaş": "Garson",
  "Selin Arslan": "Kasiyer",
  "Mert Aydın": "Kasiyer",
  "Deniz Koç": "Komi",
  "Hakan Yıldız": "Komi",
  "Zeynep Ateş": "Müdür",
};

/** Sahnedeki sırası gelince oynayan parça: `<li {...act(300)}>` (globals.css .act). */
export const at = (ms: number, extra?: CSSProperties) => ({ "--at": `${ms}ms`, ...extra }) as CSSProperties;

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[#1c1713]">{title}</p>
        {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-1.5">{children}</div>}
    </div>
  );
}

export function Card({ className, children, style }: { className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={clsx("rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]", className)} style={style}>
      {children}
    </div>
  );
}

export function PrimaryBtn({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md bg-[#2e1e16] px-2.5 text-[11px] font-medium text-[#fbf4ea]",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function GhostBtn({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-[#d6cec3] bg-white px-2 text-[11px] font-medium text-[#3a322b]", className)}>
      {children}
    </span>
  );
}

const TONES = {
  ok: "bg-ok-soft text-[#2e6a3f]",
  warn: "bg-warn-soft text-warn-ink",
  neutral: "bg-[#f5f2ee] text-muted",
  accent: "bg-crema-soft text-crema-ink",
  danger: "bg-[#fcebe8] text-[#a12e23]",
} as const;

export function Pill({ tone = "neutral", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex min-h-[18px] items-center gap-1 rounded-md px-1.5 text-[10px] font-medium leading-tight", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="px-2 py-2.5 @min-[20rem]:px-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-[0.8125rem] @min-[20rem]:text-[16px] font-semibold tabular-nums leading-tight text-[#1c1713]">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-[#7f756a]">{hint}</p>}
    </div>
  );
}

export const initials = (name: string) => name.split(" ").map((w) => w[0]).join("");

/** Pozisyon renginde baş harf dairesi (panelin Ekip sayfasındaki gibi). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={toneStyle(PEOPLE[name] ?? "Barista")}
      className={clsx("flex shrink-0 items-center justify-center rounded-full bg-tone-soft font-semibold text-tone-ink", className ?? "size-6 text-[9px]")}
    >
      {initials(name)}
    </span>
  );
}

/**
 * Vardiya kutusu (web/components/schedule/ShiftCard): tamamı pozisyonun renginde. Dolu = kişi atanmış,
 * çerçeveli beyaz = açık vardiya. Saat hiçbir genişlikte kısaltılmaz; `title` verilirse isim solda, saat sağda.
 */
export function ShiftBlock({ pos, start, end, title, note, open = false, className, style }: {
  pos: Position;
  start: string;
  end: string;
  title?: string;
  note?: string;
  open?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      style={{ ...toneStyle(pos), ...style }}
      className={clsx(
        "flex flex-wrap items-baseline gap-x-2 rounded-md px-1.5 py-[5px] text-left text-[11px] leading-[14px] tracking-[-0.02em] tabular-nums",
        open ? "bg-white text-tone-ink inset-ring-[1.5px] inset-ring-(--tone)" : pos === "Komi" ? "bg-tone text-[#1c1713]" : "bg-tone text-white",
        className,
      )}
    >
      {title && <span className="flex-auto font-semibold">{title}</span>}
      <span className={clsx("whitespace-nowrap", !title && "font-semibold")}>{start}–{end}</span>
      {note && <span className="w-full text-[10px] leading-[13px]">{note}</span>}
    </span>
  );
}
