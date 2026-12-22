import { Badge } from "@/components/ui";
import { dueLabel } from "@/lib/notes";
import { todayIso } from "@/lib/date";
import type { TaskItemDto } from "@/lib/types";

// Görevin son günü; geçtiyse ve iş bitmediyse öne çıkar.
export default function TaskDue({ task }: { task: Pick<TaskItemDto, "dueDate" | "status"> }) {
  if (!task.dueDate) return null;
  const today = todayIso();
  const overdue = task.status !== 2 && task.dueDate.slice(0, 10) < today;
  return <Badge tone={overdue ? "warning" : "neutral"}>{overdue ? "Günü geçti: " : "Son gün: "}{dueLabel(task.dueDate, today)}</Badge>;
}
