"use client";

import { ClipboardCheck, Play } from "lucide-react";
import type { ChecklistDto, ChecklistRunDto } from "@/lib/types";
import { runsOn } from "@/lib/checklist";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import ChecklistRunCard from "@/components/checklists/ChecklistRunCard";
import { useChecklistRuns } from "@/components/checklists/useChecklistRuns";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui";

// Personel kontrol listeleri. Şablonları yönetici hazırlar; personel başlatır ve işaretler.
export default function StaffChecklists({
  checklists,
  initialRuns,
  branchId,
  today,
  now,
  myId,
}: {
  checklists: ChecklistDto[];
  initialRuns: ChecklistRunDto[];
  branchId: string;
  today: string;
  now: string;
  myId: string;
}) {
  const { runs, error, setError, startingId, start, uploadingItemId, save, correct, comment, addPhoto } =
    useChecklistRuns(initialRuns, branchId, today);
  const errorRef = useReveal(error);

  const late = runs.filter((r) => r.runDate < today);
  const current = runs.filter((r) => r.runDate >= today);
  const isMine = (r: ChecklistRunDto) => r.assignees.some((a) => a.userId === myId);
  const mine = current.filter(isMine);
  const others = current.filter((r) => !isMine(r));
  // Elle başlatılanlar + bugün açılması gerekip açılmamış olanlar. Başka günün listesi gösterilmez.
  const waiting = checklists.filter(
    (c) => (c.days === 0 || runsOn(c.days, today)) && !current.some((r) => r.checklistId === c.id));

  if (runs.length === 0 && waiting.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<ClipboardCheck />}
        title="Bugün liste yok"
        description="Sana bir liste düştüğünde burada görünür."
      />
    );
  }

  const cards = (list: ChecklistRunDto[]) =>
    list.map((run) => (
      <ChecklistRunCard key={run.id} run={run} now={now} uploadingItemId={uploadingItemId} onSave={save} onCorrect={correct} onComment={comment} onPhoto={addPhoto} />
    ));

  return (
    <div className="space-y-6">
      {error && (
        <Alert ref={errorRef} tone="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {late.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">Dünden kalan</h2>
          {cards(late)}
        </section>
      )}

      {mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">Sana düşen</h2>
          {cards(mine)}
        </section>
      )}

      {others.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">{mine.length > 0 ? "Diğer listeler" : "Bugün"}</h2>
          {cards(others)}
        </section>
      )}

      {waiting.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">Başlatılmayı bekleyen</h2>
          <Card>
            <ul className="divide-y divide-line">
              {waiting.map((c) => {
                const type = metaOr(CHECKLIST_TYPE, c.type);
                return (
                  <li key={c.id} className="flex items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{c.name}</p>
                      <p className="mt-1 flex items-center gap-2 text-xs tabular-nums text-muted">
                        <Badge tone={type.tone}>{type.label}</Badge>
                        {c.items.length} madde
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      leftIcon={<Play />}
                      loading={startingId === c.id}
                      disabled={startingId !== null}
                      aria-label={`${c.name} listesini başlat`}
                      onClick={() => start(c.id)}
                    >
                      Başlat
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
