"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ScrollText } from "lucide-react";
import { Alert, Button, Checkbox, Modal } from "@/components/ui";
import { MARKETING_URL } from "@/lib/config";
import type { LegalDoc } from "@/lib/legal-content";
import LegalText from "./LegalText";

const SLACK = 12; // px: ekran yuvarlaması yüzünden "tam dip" aranmaz

/** Metin penceresi: sonuna kadar kaydırılınca onRead çağrılır. Kısa metin (kaydırma gerekmiyorsa) hemen okunmuş sayılır. */
// consent verilirse pencere bir rıza penceresidir: kutu metin bitince açılır, işaretlenince düğme çalışır.
export type ReaderConsent = { statement: string; confirmLabel: string; onConfirm: () => Promise<void>; error?: string | null };

export default function LegalReader({
  doc, onClose, onRead, alreadyRead, consent,
}: { doc: LegalDoc; onClose: () => void; onRead: () => void; alreadyRead: boolean; consent?: ReaderConsent }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(alreadyRead ? 1 : 0);
  const [done, setDone] = useState(alreadyRead);

  const check = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const ratio = max <= 0 ? 1 : Math.min(1, el.scrollTop / max);
    setProgress((p) => Math.max(p, ratio));
    if (max <= SLACK || el.scrollTop >= max - SLACK) {
      setDone(true);
      onRead();
    }
  }, [onRead]);

  // Pencere açılınca ve yazı boyutu/ekran değişince yeniden bak (kısa metin ya da geniş ekran).
  useEffect(() => {
    check();
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [check]);

  return (
    <Modal size="xl" icon={<ScrollText />} title={doc.title} description="Kutunun açılması için metni sonuna kadar kaydır." onClose={onClose}>
      <div className="h-1 shrink-0 bg-subtle" aria-hidden="true">
        <div className="h-full bg-accent transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div
        ref={box}
        onScroll={check}
        tabIndex={0}
        role="region"
        aria-label={`${doc.title} metni, kaydırılabilir`}
        data-autofocus
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:px-6"
      >
        <LegalText doc={doc} linkBase={MARKETING_URL} />
        <p className="mt-8 border-t border-line pt-4 text-center text-[13px] font-medium text-muted">Metnin sonu</p>
      </div>
      {consent && (
        <div className="shrink-0 space-y-2 border-t border-line px-5 py-3 sm:px-6">
          {consent.error && <Alert tone="danger">{consent.error}</Alert>}
          <label className={`flex items-start gap-2.5 text-sm ${done ? "cursor-pointer text-ink" : "cursor-not-allowed text-faint"}`}>
            <Checkbox className="mt-0.5" checked={agreed} disabled={!done} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{consent.statement}</span>
          </label>
          {!done && <p className="text-xs text-muted">Kutuyu işaretlemek için metni sonuna kadar kaydır.</p>}
        </div>
      )}
      <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-subtle/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p role="status" className={done ? "flex items-center gap-1.5 text-[13px] font-medium text-success-ink" : "text-[13px] text-muted"}>
          {done ? (
            <>
              <Check aria-hidden="true" className="size-4" /> Metni sonuna kadar okudun.
            </>
          ) : (
            `Okunan: %${Math.round(progress * 100)}`
          )}
        </p>
        {consent ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Rıza vermiyorum</Button>
            <Button
              type="button"
              loading={busy}
              disabled={!done || !agreed}
              onClick={async () => {
                setBusy(true);
                try { await consent.onConfirm(); } finally { setBusy(false); }
              }}
            >
              {consent.confirmLabel}
            </Button>
          </div>
        ) : (
          <Button type="button" variant={done ? "primary" : "secondary"} onClick={onClose}>
            {done ? "Tamam, kapat" : "Kapat"}
          </Button>
        )}
      </div>
    </Modal>
  );
}
