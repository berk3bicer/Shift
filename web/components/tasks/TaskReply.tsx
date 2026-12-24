import { MessageSquareText } from "lucide-react";
import type { TaskItemDto } from "@/lib/types";

// Personelin yazdığı yazı: görev cevabı ve kontrol listesi notu. by yalnız yazan, satırda zaten
// adı duran kişi değilse verilir.
export function StaffWords({ text, by, label, className = "" }: { text: string; by: string | null; label: string; className?: string }) {
  return (
    <div className={`flex gap-2 rounded-lg bg-subtle px-3 py-2 text-[13px] leading-5 text-ink-soft ${className}`}>
      <MessageSquareText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-faint" />
      <p className="min-w-0 whitespace-pre-line break-words">
        <span className={by ? "font-medium text-ink" : "sr-only"}>{by ?? label}: </span>
        {text}
      </p>
    </div>
  );
}

// Görevi yapanın cevabı; yöneticinin panosunda da personelin listesinde de aynı görünür.
export default function TaskReply({ task, className }: { task: TaskItemDto; className?: string }) {
  if (!task.reply) return null;
  const by = task.replyByUserName && task.replyByUserName !== task.assignedUserName ? task.replyByUserName : null;
  return <StaffWords text={task.reply} by={by} label="Cevap" className={className} />;
}
