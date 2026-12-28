"use client";

import { useRef } from "react";
import { Upload } from "lucide-react";
import { ACCEPTED_FILES } from "@/lib/documents";
import { Alert, Button, type ButtonVariant } from "@/components/ui";

// Gizli dosya girişi ve onu açan düğme (bordro dosyasındaki düzen). Telefonda kamera ya da dosya seçilir.
export default function FilePick({ label, variant = "secondary", multiple = true, loading, disabled, onFiles }: {
  label: string;
  variant?: ButtonVariant;
  multiple?: boolean; // birden çok sayfa
  loading?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant={variant} className="h-11!" leftIcon={<Upload />} loading={loading} disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={ACCEPTED_FILES}
        className="hidden"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </>
  );
}

export function UploadError({ error, onRetry, onDismiss }: { error: string; onRetry: (() => unknown) | null; onDismiss: () => void }) {
  return (
    <Alert tone="danger" onDismiss={onDismiss}>
      {error}
      {onRetry && <Button type="button" variant="secondary" size="sm" className="mt-2 block" onClick={() => void onRetry()}>Tekrar dene</Button>}
    </Alert>
  );
}
