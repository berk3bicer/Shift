import type { ReactNode } from "react";
import clsx from "clsx";

// Ürün minyatürlerinin ortak küçük parçaları. Statik, sunucu-güvenli (hook/Date/random yok).
// Renkler gerçek panelin (web/app/globals.css) değerleriyle birebir: ink #1c1713, faint #7f756a,
// subtle #f5f2ee, sidebar #f4f1ec, canvas #faf8f5.

export type Position = "Barista" | "Kasiyer" | "Komi" | "Müdür";

export const POS_BG: Record<Position, string> = {
  Barista: "bg-pos-barista",
  Kasiyer: "bg-pos-kasiyer",
  Komi: "bg-pos-komi",
  Müdür: "bg-pos-mudur",
};

export const PEOPLE: Record<string, Position> = {
  "Elif Şahin": "Barista",
  "Mert Aydın": "Kasiyer",
  "Deniz Koç": "Komi",
  "Zeynep Ateş": "Müdür",
  "Hakan Yıldız": "Komi",
  "Selin Arslan": "Kasiyer",
  "Emre Doğan": "Barista",
};

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[#1c1713]">{title}</p>
        {sub && <p className="mt-0.5 text-[10px] text-muted">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-1.5">{children}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={clsx("rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]", className)}>
      {children}
    </div>
  );
}

export function PrimaryBtn({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex h-6 items-center justify-center gap-1 rounded-md bg-[#2e1e16] px-2.5 text-[10px] font-medium text-[#fbf4ea]",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function GhostBtn({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center justify-center gap-1 rounded-md border border-[#d6cec3] bg-white px-2 text-[10px] font-medium text-[#3a322b]">
      {children}
    </span>
  );
}

const TONES = {
  ok: "bg-ok-soft text-[#2e6a3f]",
  warn: "bg-warn-soft text-warn-ink",
  neutral: "bg-[#f5f2ee] text-muted",
  accent: "bg-crema-soft text-crema-ink",
  info: "bg-[#e7f0f8] text-[#2b5c8a]",
  danger: "bg-[#fcebe8] text-[#a12e23]",
} as const;

export function Pill({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={clsx("inline-flex h-4 items-center rounded-full px-1.5 text-[9px] font-medium", TONES[tone])}>
      {children}
    </span>
  );
}

/** Panel bant etiketi (text-label uppercase) — ürünün gerçek etiketi, minyatür içinde serbest. */
export function BandLabel({ children }: { children: ReactNode }) {
  return <span className="text-[9px] font-semibold uppercase tracking-[0.06em] text-muted">{children}</span>;
}

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="px-3 py-2.5">
      <p className="text-[10px] text-muted">{label}</p>
      <p className="mt-0.5 text-[16px] font-semibold tabular-nums leading-tight text-[#1c1713]">{value}</p>
      {hint && <p className="mt-0.5 text-[9px] text-[#7f756a]">{hint}</p>}
    </Card>
  );
}

/** Vardiya kartı: 3px sol renk şeridi + ad + saat + pozisyon (web/components/schedule/ShiftCard). */
export function ShiftChip({
  name,
  start,
  end,
  className,
  style,
}: {
  name?: string;
  start: string;
  end: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const pos = name ? PEOPLE[name] : undefined;
  return (
    <span
      className={clsx(
        "relative block overflow-hidden rounded-md border bg-white py-1 pl-2.5 pr-1.5 shadow-[var(--shadow-chip)]",
        pos ? "border-line" : "border-dashed border-[#d6cec3]",
        className,
      )}
      style={style}
    >
      <span
        aria-hidden="true"
        className={clsx("absolute inset-y-0 left-0 w-[3px]", pos ? POS_BG[pos] : "bg-[#d6cec3]")}
      />
      <span
        className={clsx(
          "block truncate text-[11px] font-medium leading-tight",
          pos ? "text-[#1c1713]" : "text-[#7f756a]",
        )}
      >
        {name ?? "Açık vardiya"}
      </span>
      <span className="mt-px block truncate text-[10px] tabular-nums leading-tight text-muted">
        {start}–{end}
      </span>
      <span className="block truncate text-[10px] leading-tight text-[#7f756a]">{pos ?? "Komi"}</span>
    </span>
  );
}
