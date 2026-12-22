import { Angry, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

const FACES: Record<number, { icon: LucideIcon; color: string }> = {
  1: { icon: Angry, color: "text-danger" },
  2: { icon: Frown, color: "text-warning" },
  3: { icon: Meh, color: "text-muted" },
  4: { icon: Smile, color: "text-success" },
  5: { icon: Laugh, color: "text-success" },
};

/** Beş yüzden biri. Anlamı yanındaki yazı taşır, simge süs sayılır. */
export default function Face({ score, className }: { score: number; className?: string }) {
  const { icon: Icon, color } = FACES[score] ?? FACES[3];
  return <Icon aria-hidden="true" className={cn("size-5 shrink-0", color, className)} />;
}
