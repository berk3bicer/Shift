"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button, Card } from "@/components/ui";

/** Üç adımın kabuğu: açık olan içeriğiyle, tamamlanan tek satır, sırası gelmeyen yalnız adıyla. */
export default function Step({
  title,
  open,
  done,
  summary,
  onEdit,
  children,
}: {
  title: string;
  open: boolean;
  done?: boolean;
  summary?: ReactNode;
  onEdit?: () => void;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  // Adım sonradan açılınca başlığı görünsün ve odak oraya gitsin.
  useEffect(() => {
    if (open && !wasOpen.current) {
      ref.current?.scrollIntoView({ block: "start" });
      ref.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <Card ref={ref} className="scroll-mt-20 overflow-hidden">
      <div className="flex min-h-14 items-center gap-3 px-5 py-3 max-sm:px-4">
        <div className="min-w-0 flex-1">
          <h2 tabIndex={-1} className={`flex items-center gap-2 text-heading outline-none ${open || done ? "text-ink" : "text-muted"}`}>
            {done && !open && <Check aria-label="Tamam" className="size-4 shrink-0 text-success" strokeWidth={2.25} />}
            {title}
          </h2>
          {!open && summary && <p className="mt-0.5 break-words text-[13px] text-muted">{summary}</p>}
        </div>
        {!open && onEdit && (
          <Button type="button" variant="ghost" size="sm" onClick={onEdit} aria-label={`${title}: değiştir`}>
            Değiştir
          </Button>
        )}
      </div>
      {open && <div className="border-t border-line">{children}</div>}
    </Card>
  );
}
