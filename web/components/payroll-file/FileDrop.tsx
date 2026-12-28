"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui";

const MAX_BYTES = 2 * 1024 * 1024;

export default function FileDrop({
  fileName,
  loading,
  onFile,
  onProblem,
}: {
  fileName?: string; // yüklendiyse kutu yerine tek satır
  loading: boolean;
  onFile: (file: File) => void;
  onProblem: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(file: File | undefined) {
    if (!file || loading) return;
    if (file.size > MAX_BYTES) return onProblem("Dosya 2 MB'tan büyük. Yalnız o ayın boş puantaj dosyasını yükle.");
    onFile(file);
  }

  const picker = (
    <input
      ref={input}
      type="file"
      accept=".xlsx,.xls,.csv,.txt"
      className="hidden"
      onChange={(e) => {
        take(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
  const drop = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); },
  };

  if (fileName) {
    return (
      <div {...drop} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg ${over ? "bg-accent-soft" : ""}`}>
        <p className="min-w-0 break-all text-sm font-medium text-ink">{fileName}</p>
        <Button type="button" variant="ghost" size="sm" loading={loading} onClick={() => input.current?.click()}>
          Başka dosya seç
        </Button>
        {picker}
      </div>
    );
  }

  return (
    <div
      {...drop}
      className={`flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${over ? "border-accent bg-accent-soft" : "border-line-strong"}`}
    >
      <Button type="button" variant="secondary" leftIcon={<Upload />} loading={loading} onClick={() => input.current?.click()}>
        Dosya seç
      </Button>
      <p className="text-[13px] text-muted">Excel (.xlsx) ya da CSV. Dosya saklanmaz.</p>
      {picker}
    </div>
  );
}
