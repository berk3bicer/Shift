import Link from "next/link";
import { ClipboardCheck, ListTodo } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { DayWork } from "@/lib/day-work";
import MoreRows from "./MoreRows";

const SHOWN = 5;

export default function DayWorkCard({ work }: { work: DayWork[] }) {
  const shown = work.length > SHOWN + 1 ? SHOWN : work.length;
  const row = ({ key, href, title, detail, state }: DayWork) => {
    const Icon = href === "/tasks" ? ListTodo : ClipboardCheck;
    return (
      <li key={key}>
        <Link href={href} className="flex items-start gap-3 px-5 py-2.5 transition-colors hover:bg-subtle">
          <Icon aria-hidden="true" className="mt-px size-[18px] shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className={cn("block text-sm font-medium wrap-anywhere", state === "done" ? "text-muted" : "text-ink")}>{title}</span>
            {detail && <span className="block text-[13px] text-muted">{detail}</span>}
          </span>
          {state === "late" && <Badge tone="warning">Gecikti</Badge>}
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
