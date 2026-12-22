"use client";

import { ClipboardCheck, Play } from "lucide-react";
import type { ChecklistDto, ChecklistRunDto } from "@/lib/types";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import ChecklistRunCard from "@/components/checklists/ChecklistRunCard";
import { useChecklistRuns } from "@/components/checklists/useChecklistRuns";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui";

// Personel kontrol listeleri. Şablonları yönetici hazırlar; personel başlatır ve işaretler.
export default function StaffChecklists({
  checklists,
  initialRuns,
  branchId,
  today,
}: {
  checklists: ChecklistDto[];
  initialRuns: ChecklistRunDto[];
  branchId: string;
  today: string;
}) {
  const { runs, error, setError, startingId, start, uploadingItemId, toggle, addPhoto } =
    useChecklistRuns(initialRuns, branchId, today);

  const late = runs.filter((r) => r.runDate < today);
  const current = runs.filter((r) => r.runDate >= today);
  const waiting = checklists.filter((c) => !current.some((r) => r.checklistId === c.id));

  if (runs.length === 0 && checklists.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<ClipboardCheck />}
        title="Henüz kontrol listesi yok"
        description="Yöneticin bir liste hazırladığında burada görünür."
      />
    );
  }

  const cards = (list: ChecklistRunDto[]) =>
    list.map((run) => (
      <ChecklistRunCard key={run.id} run={run} uploadingItemId={uploadingItemId} onToggle={toggle} onPhoto={addPhoto} />
    ));

  return (
    <div className="space-y-6">
      {error && (
        <Alert tone="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {late.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">Dünden kalan</h2>
          {cards(late)}
        </section>
      )}

      {current.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-heading text-ink">Bugün</h2>
          {cards(current)}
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
