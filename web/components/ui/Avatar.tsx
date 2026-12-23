import { cn } from "@/lib/cn";

// Baş harf avatarı. Renk isimden deterministik seçilir (aynı kişi her ekranda aynı renk).
// Palet sıcak ve yumuşak; metin/zemin çiftleri AA. Bu dosya avatar paletinin TEK yeridir.
const PALETTE = [
  "bg-[#f3e6d8] text-[#6f4e37]", // latte
  "bg-[#e3ecdf] text-[#365a3a]", // adaçayı
  "bg-[#f7e2d8] text-[#8a3b20]", // kiremit
  "bg-[#e3e9f1] text-[#2f4a68]", // arduvaz
  "bg-[#ece4f1] text-[#57406e]", // lavanta
  "bg-[#faeccf] text-[#734a06]", // bal
];

const SIZES = {
  xs: "size-6 text-[11px]",
  sm: "size-7 text-[11px]",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
};

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toLocaleUpperCase("tr-TR");
}

function paletteFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function Avatar({
  name,
  size = "md",
  toned = false,
  className,
}: {
  name: string | null | undefined;
  /** Renk isimden değil, saran öğenin `--tone` renginden gelir (pozisyona göre gruplu listeler). */
  toned?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const safe = name?.trim() || "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-normal",
        SIZES[size],
        toned ? "bg-tone-soft text-tone-ink" : safe === "?" ? "bg-subtle text-faint" : paletteFor(safe),
        className,
      )}
    >
      {safe === "?" ? "?" : initials(safe)}
    </span>
  );
}
