import Link from "next/link";
import { Check, ClipboardCheck, ListTodo } from "lucide-react";
import { Avatar, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { DayWork } from "@/lib/day-work";
import MoreRows from "./MoreRows";

const SHOWN = 4;
const TILE = {
  late: "bg-warning-soft text-warning-ink",
  open: "bg-subtle text-ink-soft",
  done: "bg-success-soft text-success-ink",
};

// Listede ne kadarının bittiği çizgiyle, görevde kimin üstünde olduğu yüzüyle görünür.
export default function DayWorkCard({ work }: { work: DayWork[] }) {
  const shown = work.length > SHOWN + 1 ? SHOWN : work.length;
  const row = ({ key, href, title, detail, state, progress, person }: DayWork) => {
    const Icon = state === "done" ? Check : href === "/tasks" ? ListTodo : ClipboardCheck;
    return (
      <li key={key}>
        <Link href={href} className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-subtle">
          <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TILE[state])}><Icon className="size-[18px]" strokeWidth={1.75} /></span>
          <span className="min-w-0 flex-1">
            <span className={cn("block text-sm font-medium wrap-anywhere", state === "done" ? "text-muted" : "text-ink")}>{title}</span>
            {(detail || state === "late") && (
              <span className="block text-[13px] text-muted">
                {state === "late" && <span className="font-medium text-warning-ink">Gecikti</span>}
                {state === "late" && detail && ", "}
                {detail}
              </span>
            )}
          </span>
          {progress !== null && (
            <span aria-hidden="true" className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-ink/10">
              <span className="block h-full origin-left rounded-full bg-success" style={{ transform: `scaleX(${progress})` }} />
            </span>
          )}
          {person && <Avatar name={person} size="sm" className="max-sm:hidden" />}
        </Link>
      </li>
    );
  };
  return (
    <Card className="overflow-hidden pb-2 pt-3">
      <h2 className="flex h-10 items-center px-5 text-heading text-ink desk:h-8">Bugünün işleri</h2>
      <ul className="pt-1">{work.slice(0, shown).map(row)}</ul>
      {work.length > shown && <MoreRows label={`${work.length - shown} iş daha`}>{work.slice(shown).map(row)}</MoreRows>}
    </Card>
  );
}
