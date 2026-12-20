import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Etiket + kontrol + yardım/hata metni. Erişilebilirlik: htmlFor ile kontrolün id'sini
// eşle (ör. <Field label="E-posta" htmlFor="email"><Input id="email" … /></Field>).
// Hata varsa kontrole aria-invalid="true" de ver.
export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional = false,
  className,
  children,
}: {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink-soft"
        >
          <span>{label}</span>
          {optional && <span className="text-xs font-normal text-faint">İsteğe bağlı</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
