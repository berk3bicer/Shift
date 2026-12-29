"use client";

import { useRef, useState } from "react";
import { Camera, CircleSlash, MessageSquareText, Minus, RotateCcw, Trash2 } from "lucide-react";
import type { ChecklistRunDto, ChecklistRunItemDto } from "@/lib/types";
import { formatAmount, isLate, isOut, limitLabel, parseAmount } from "@/lib/checklist";
import { formatInstantTime, formatTime } from "@/lib/date";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { Badge, Button, Card, Checkbox, IconButton, Input, Spinner, Textarea } from "@/components/ui";
import { StaffWords } from "@/components/tasks/TaskReply";
import type { ItemChange } from "./useChecklistRuns";
import { usePilot } from "@/components/shell/PilotContext";

// Bir liste: ilerleme, kimin işi, maddeler, kim/ne zaman ve kanıt fotoğrafı.
// Yönetim paneli ve personel ekranı aynı kartı kullanır; geçmiş günler salt okunurdur.
export default function ChecklistRunCard({
  run,
  now,
  readOnly = false,
  uploadingItemId,
  onSave,
  onCorrect,
  onComment,
  onPhoto,
  onRemove,
  removing = false,
}: {
  run: ChecklistRunDto;
  onRemove?: () => void; // yanlışlıkla açılan liste; yalnız el değmemişken
  removing?: boolean;
  now: string; // duvar saati "YYYY-MM-DDTHH:mm"
  readOnly?: boolean;
  uploadingItemId: string | null;
  onSave: (runId: string, item: ChecklistRunItemDto, change: ItemChange) => void;
  onCorrect: (runId: string, item: ChecklistRunItemDto, note: string) => Promise<boolean>;
  onComment: (runId: string, item: ChecklistRunItemDto, text: string) => Promise<boolean>;
  onPhoto: (runId: string, item: ChecklistRunItemDto, file: File) => void;
}) {
  const done = run.items.filter((i) => i.isChecked || i.isSkipped).length;
  const total = run.items.length;
  const meta = metaOr(CHECKLIST_TYPE, run.type);
  const untouched = run.items.every((i) => !i.isChecked && !i.isSkipped && !i.comment && !i.note && i.value === null && i.readings.length === 0 && i.attachments.length === 0);
  const info = [
    run.dueAt && `Bitirme saati ${formatTime(run.dueAt)}`,
    run.assignees.length > 0
      ? run.assignees.map((a) => a.fullName).join(", ")
      : run.startedByUserName && `${run.startedByUserName} başlattı, ${formatInstantTime(run.startedAt)}`,
  ].filter(Boolean).join(" · ");

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <div className="min-w-40 flex-1">
          <h3 className="text-sm font-medium text-ink">{run.checklistName}</h3>
          {info && <p className="mt-0.5 text-xs tabular-nums text-muted">{info}</p>}
        </div>
        {run.completedAt ? (
          <Badge tone="success" dot>
            Tamamlandı{run.completedByUserName ? ` · ${run.completedByUserName}` : ""}
          </Badge>
        ) : isLate(run, now) ? (
          <Badge tone="warning">Saati geçti</Badge>
        ) : null}
        <div className="flex w-full items-center gap-2.5 sm:w-44">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-success transition-[width] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none"
              style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }}
            />
          </div>
          <span className="text-xs tabular-nums text-muted">
            {done}/{total}
          </span>
          {onRemove && !readOnly && untouched && (
            <IconButton type="button" size="sm" className="-my-2 -mr-2 text-faint!" label={`${run.checklistName}: açılan listeyi sil`} loading={removing} onClick={onRemove}>
              <Trash2 />
            </IconButton>
          )}
        </div>
      </div>

      <ul className="divide-y divide-line border-t border-line">
        {run.items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            readOnly={readOnly}
            uploading={uploadingItemId === item.id}
            onSave={(change) => onSave(run.id, item, change)}
            onCorrect={(note) => onCorrect(run.id, item, note)}
            onComment={(text) => onComment(run.id, item, text)}
            onPhoto={(file) => onPhoto(run.id, item, file)}
          />
        ))}
      </ul>
    </Card>
  );
}

function ItemRow({
  item,
  readOnly,
  uploading,
  onSave,
  onCorrect,
  onComment,
  onPhoto,
}: {
  item: ChecklistRunItemDto;
  readOnly: boolean;
  uploading: boolean;
  onSave: (change: ItemChange) => void;
  onCorrect: (note: string) => Promise<boolean>;
  onComment: (text: string) => Promise<boolean>;
  onPhoto: (file: File) => void;
}) {
  const pilot = usePilot();
  // iPhone'un sayı klavyesinde eksi yok: eksi derecede çalışan dolapta işaret hazır gelir, düğmeyle değişir.
  const below = item.max !== null && item.max < 0;
  const signed = below || (item.min !== null && item.min < 0) || !!item.unit?.includes("°");
  const [amount, setAmount] = useState(below ? "-" : "");
  const [remeasuring, setRemeasuring] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [fix, setFix] = useState("");
  const [skipping, setSkipping] = useState(false);
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState<string | null>(null); // null = not alanı kapalı
  const [commenting, setCommenting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const open = !item.isChecked && !item.isSkipped;
  const limits = limitLabel(item.min, item.max, item.unit);
  const outNow = item.value !== null && isOut(item.value, item.min, item.max);
  const measuring = !readOnly && !skipping && item.kind === 1 && (open || remeasuring);
  // Not bekleyen son sınır dışı ölçüm. İyimser satırın kişisi henüz yok; not için sunucu kaydı beklenir.
  const waiting = item.readings.findLast((r) => r.isOut && !r.correction && r.byName);
  // Üstte görünen son değer dışında anlatılacak geçmiş: eski ölçümler ve düzeltme notları.
  const past = item.readings.filter((r, i) => r.correction || item.value === null || i < item.readings.length - 1);

  function measure() {
    const value = parseAmount(amount);
    if (value === null) {
      setHint(/\d|[a-zçğıöşü]/i.test(amount) ? "Sayı olarak yaz, örneğin 4,5." : "Önce değeri yaz.");
      amountRef.current?.focus();
      return;
    }
    setAmount(below ? "-" : "");
    setRemeasuring(false);
    setHint(null);
    onSave({ isChecked: true, value });
  }

  function check() {
    setHint(null);
    if (item.isChecked) return onSave({ isChecked: false });
    if (item.kind === 1) return measure();
    if (item.kind === 2 && item.attachments.length === 0) return setHint("Önce fotoğraf ekle.");
    onSave({ isChecked: true });
  }

  async function correct() {
    if (!fix.trim()) return setHint("Ne yaptığını kısaca yaz.");
    setHint(null);
    setCorrecting(true);
    if (await onCorrect(fix.trim())) setFix("");
    setCorrecting(false);
  }

  function skip() {
    if (!reason.trim()) return setHint("Neden yapılamadığını kısaca yaz.");
    onSave({ isChecked: false, skip: true, note: reason.trim() });
    setSkipping(false);
    setReason("");
    setHint(null);
  }

  async function comment() {
    const text = (draft ?? "").trim();
    if (text === (item.comment ?? "")) return setDraft(null);
    setCommenting(true);
    if (await onComment(text)) setDraft(null);
    setCommenting(false);
  }

  return (
    <li className="px-5 py-3">
      <div className="flex items-start gap-3">
        <label className={`flex min-w-0 flex-1 items-start gap-3 ${readOnly ? "" : "cursor-pointer"}`}>
          <Checkbox className="mt-0.5" checked={item.isChecked} disabled={readOnly} onChange={check} />
          <span className="min-w-0">
            <span data-on={item.isChecked} className={`ui-strike inline text-sm ${open ? "text-ink" : "text-muted"}`}>
              {item.text}
            </span>
            {item.value !== null && (
              <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium tabular-nums text-ink">
                {formatAmount(item.value, item.unit)}
                {outNow && <Badge tone="danger">Sınır dışı</Badge>}
              </span>
            )}
            {limits && (open || outNow) && <span className="mt-0.5 block text-xs tabular-nums text-muted">Olması gereken: {limits}</span>}
            {open && item.kind === 2 && item.attachments.length === 0 && (
              <span className="mt-0.5 block text-xs text-muted">Fotoğrafla kapanır</span>
            )}
            {item.isSkipped && <span className="mt-0.5 block text-xs font-medium text-warning-ink">Yapılamadı: {item.note}</span>}
            {!open && item.checkedByUserName && (
              <span className="mt-0.5 block text-xs tabular-nums text-muted">
                {item.checkedByUserName}
                {item.checkedAt && ` · ${formatInstantTime(item.checkedAt)}`}
              </span>
            )}
          </span>
        </label>

        {!readOnly && (
          <div className="flex shrink-0 items-center">
            {item.isSkipped ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => onSave({ isChecked: false })}>
                Geri al
              </Button>
            ) : (
              open && (
                <IconButton
                  type="button"
                  size="sm"
                  label={`${item.text}: yapılamadı`}
                  aria-expanded={skipping}
                  onClick={() => { setSkipping((s) => !s); setDraft(null); setHint(null); }}
                >
                  <CircleSlash />
                </IconButton>
              )
            )}
            <IconButton
              type="button"
              size="sm"
              label={`${item.text}: ${item.comment ? "notu düzenle" : "not yaz"}`}
              title={item.comment ? "Notu düzenle" : "Not yaz"}
              aria-expanded={draft !== null}
              onClick={() => { setDraft((d) => (d === null ? item.comment ?? "" : null)); setSkipping(false); }}
            >
              <MessageSquareText />
            </IconButton>
            {uploading ? (
              <span className="flex size-8 items-center justify-center touch:size-10">
                <Spinner />
              </span>
            ) : pilot ? null : (
              <label
                className="flex size-8 touch:size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors focus-within:ring-2 focus-within:ring-accent/60 hover:bg-ink/[0.05] hover:text-ink"
                title="Fotoğraf ekle"
              >
                <Camera className="size-4" />
                <span className="sr-only">{item.text}: fotoğraf ekle</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    setHint(null);
                    if (file) onPhoto(file);
                  }}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {past.length > 0 && (
        <ul className="ml-7 mt-1.5 space-y-0.5 text-xs tabular-nums text-muted">
          {past.map((r) => (
            <li key={r.at}>
              {formatInstantTime(r.at)} · {formatAmount(r.value, item.unit)}
              {r.isOut && " (sınır dışı)"}
              {r.correction && `: ${r.correction}`}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && waiting && (
        <form className="ml-7 mt-2 max-w-md" onSubmit={(e) => { e.preventDefault(); correct(); }}>
          <label htmlFor={`fix-${item.id}`} className="text-xs font-medium text-ink-soft">
            {formatAmount(waiting.value, item.unit)} için ne yaptın?
          </label>
          <div className="mt-1 flex items-center gap-2">
            <Input
              id={`fix-${item.id}`}
              maxLength={200}
              placeholder="Örneğin: kapı aralıktı, kapattım"
              value={fix}
              onChange={(e) => setFix(e.target.value)}
            />
            <Button type="submit" size="sm" variant="secondary" loading={correcting}>
              Kaydet
            </Button>
          </div>
        </form>
      )}
      {!readOnly && outNow && !remeasuring && (
        <Button type="button" size="sm" variant="ghost" className="ml-5 mt-1" leftIcon={<RotateCcw />} onClick={() => setRemeasuring(true)}>
          Yeniden ölç
        </Button>
      )}

      {measuring && (
        <form className="ml-7 mt-2 flex max-w-xs items-center gap-2" onSubmit={(e) => { e.preventDefault(); measure(); }}>
          {signed && (
            <IconButton
              type="button"
              variant="secondary"
              label={`${item.text}: eksi işaretini değiştir`}
              aria-pressed={amount.startsWith("-")}
              onClick={() => { setAmount((a) => (a.startsWith("-") ? a.slice(1) : `-${a}`)); amountRef.current?.focus(); }}
            >
              <Minus />
            </IconButton>
          )}
          <Input
            ref={amountRef}
            inputMode="decimal"
            aria-label={`${item.text}: değer`}
            aria-invalid={!!hint}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {item.unit && <span className="shrink-0 text-sm text-muted">{item.unit}</span>}
          <Button type="submit" size="sm" variant="secondary">
            Kaydet
          </Button>
        </form>
      )}
      {!readOnly && open && skipping && (
        <form className="ml-7 mt-2 flex max-w-md items-center gap-2" onSubmit={(e) => { e.preventDefault(); skip(); }}>
          <Input
            autoFocus
            maxLength={200}
            aria-label={`${item.text}: neden yapılamadı`}
            placeholder="Neden yapılamadı?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary">
            Kaydet
          </Button>
        </form>
      )}
      {draft !== null && !readOnly ? (
        <form className="ml-7 mt-2 max-w-md space-y-2" onSubmit={(e) => { e.preventDefault(); void comment(); }}>
          <Textarea
            autoFocus
            rows={2}
            maxLength={500}
            aria-label={`${item.text}: not`}
            placeholder="Örn: iki koli kaldı"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>Vazgeç</Button>
            <Button type="submit" size="sm" variant="secondary" loading={commenting}>Kaydet</Button>
          </div>
        </form>
      ) : item.comment && (
        <StaffWords
          className="ml-7 mt-2"
          label="Not"
          text={item.comment}
          by={item.commentByUserName !== item.checkedByUserName ? item.commentByUserName : null}
        />
      )}
      {hint && <p role="alert" className="ml-7 mt-1.5 text-xs text-danger-ink">{hint}</p>}

      {item.attachments.length > 0 && (
        <div className="ml-7 mt-2.5 flex flex-wrap gap-2">
          {item.attachments.map((att) => (
            <a
              key={att.id}
              href={att.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="block w-32 overflow-hidden rounded-lg border border-line"
              title={att.fileName ?? "Kanıt"}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={att.downloadUrl} alt={`${item.text}: kanıt fotoğrafı`} className="h-20 w-full object-cover" />
            </a>
          ))}
        </div>
      )}
    </li>
  );
}
