"use client";

import { useId, useState } from "react";
import { BookOpenText, Check } from "lucide-react";
import { Button, Checkbox } from "@/components/ui";
import type { LegalDoc } from "@/lib/legal-content";
import LegalReader from "./LegalReader";

/**
 * Metni açıp sonuna kadar okumadan işaretlenemeyen onay kutusu. Kutu, metin okunana kadar kapalıdır;
 * sürüm değişirse (yeni mount) okuma yeniden istenir. Okuma yalnız bu ekranda bilinir, sunucu kaydı kutudaki sürümdür.
 */
export default function LegalConsent({
  doc, checked, onChange, openLabel, statement,
}: { doc: LegalDoc; checked: boolean; onChange: (checked: boolean) => void; openLabel: string; statement: string }) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const hintId = useId();

  return (
    <div className="space-y-2 rounded-xl border border-line bg-subtle/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[13px] font-medium text-ink">{doc.title}</p>
        <Button type="button" size="sm" className="shrink-0" variant={read ? "ghost" : "secondary"} leftIcon={read ? <Check /> : <BookOpenText />} onClick={() => setOpen(true)}>
          {read ? "Yeniden aç" : openLabel}
        </Button>
      </div>
      <label className={`flex items-start gap-2.5 text-[13px] ${read ? "cursor-pointer text-ink-soft" : "cursor-not-allowed text-faint"}`}>
        <Checkbox className="mt-0.5" checked={checked} disabled={!read} aria-describedby={read ? undefined : hintId} onChange={(e) => onChange(e.target.checked)} />
        <span>{statement}</span>
      </label>
      {!read && (
        <p id={hintId} className="text-xs text-muted">
          Kutuyu işaretlemek için önce metni aç ve sonuna kadar kaydır.
        </p>
      )}
      {open && <LegalReader doc={doc} alreadyRead={read} onRead={() => setRead(true)} onClose={() => setOpen(false)} />}
    </div>
  );
}
