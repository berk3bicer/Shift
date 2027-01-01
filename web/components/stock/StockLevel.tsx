import { cn } from "@/lib/cn";
import { level } from "@/lib/stock";
import { StockState, type StockItemDto } from "@/lib/types";

const FILL: Record<number, string> = {
  [StockState.Ok]: "bg-success",
  [StockState.Low]: "bg-warning",
  [StockState.Out]: "bg-danger",
};

/** Eldekinin hedefe göre doluluğu; ince çizgi uyarı sınırıdır. Sayı yanında hep yazar, çubuk süs sayılır. */
export default function StockLevel({ item, className }: { item: StockItemDto; className?: string }) {
  const bar = level(item);
  if (!bar) return <span aria-hidden="true" className={className} />;
  return (
    <span aria-hidden="true" className={cn("relative block h-1.5 rounded-full bg-ink/[0.07]", className)}>
      <span className={cn("absolute inset-y-0 left-0 rounded-full", FILL[item.state])} style={{ width: `${bar.fill}%` }} />
      {bar.mark !== null && <span className="absolute -inset-y-[3px] w-px bg-ink/40" style={{ left: `${bar.mark}%` }} />}
    </span>
  );
}
