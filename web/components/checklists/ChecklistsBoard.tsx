"use client";

import { cn } from "@/lib/cn";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardCheck, ListPlus, Pencil, Play, Plus, Trash2 } from "lucide-react";
import type { BranchDto, ChecklistDto, ChecklistRunDto, ChecklistRunSummaryDto, PositionDto, SectorPackDto } from "@/lib/types";
import { deleteChecklist } from "@/lib/api-client";
import { doneRate, repeatLabel } from "@/lib/checklist";
import { addDaysIso, formatDayLong } from "@/lib/date";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, IconButton, PageHeader, useConfirm } from "@/components/ui";
import ChecklistForm from "./ChecklistForm";
import ChecklistRunCard from "./ChecklistRunCard";
import { useChecklistRuns } from "./useChecklistRuns";

export default function ChecklistsBoard({
  checklists,
  initialRuns,
  history,
  branch,
  branches,
  positions,
  date,
  today,
  now,
  canEditTemplates,
  allBranches,
  isOwner,
  presets,
}: {
  checklists: ChecklistDto[];
  initialRuns: ChecklistRunDto[];
  history: ChecklistRunSummaryDto[]; // bugünden önceki 7 gün
  branch: BranchDto;
  branches: BranchDto[];
  positions: PositionDto[];
  date: string; // gösterilen gün
  today: string;
  now: string;
  canEditTemplates: boolean;
  allBranches: boolean;
  isOwner: boolean; // Hazır kurulum yalnız sahibindir
  presets: SectorPackDto["lists"];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const { runs, error, setError, flashError, startingId, start, removingId, removeRun, uploadingItemId, save, correct, comment, addPhoto } =
    useChecklistRuns(initialRuns, branch.id, today);
  const [form, setForm] = useState<{ editing: ChecklistDto | null } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isToday = date === today;
  const yesterday = addDaysIso(today, -1);
  async function confirmRemoveRun(runId: string, name: string) {
    const ok = await confirm({
      title: "Açılan liste silinsin mi?",
      description: `"${name}" bugünkü listelerden kalkar, hazırladığın liste durur.`,
      confirmLabel: "Listeyi sil",
      tone: "danger",
    });
    if (ok) await removeRun(runId);
  }
  const leftYesterday = history.filter((r) => r.runDate === yesterday && !r.completedAt);

  async function remove(list: ChecklistDto) {
    const ok = await confirm({
      title: `${list.name} silinsin mi?`,
      description: "Yeni günlerde açılmaz. Geçmiş kayıtlar durur.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setDeletingId(list.id);
    try {
      await deleteChecklist(list.id);
      router.refresh();
    } catch (err) {
      flashError(err instanceof Error ? err.message : "Liste silinemedi");
    } finally {
      setDeletingId(null);
    }
  }

  const newButton = (
    <Button type="button" leftIcon={<Plus />} onClick={() => setForm({ editing: null })}>
      Yeni liste
    </Button>
  );

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Kontrol Listeleri"
        description="Listeyi bir kez hazırla, günü gelince vardiyadaki kişinin telefonuna düşsün."
        actions={canEditTemplates ? newButton : undefined}
      />

      <div className="space-y-6">
        {error && (
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}
        {isToday && leftYesterday.length > 0 && (
          <Alert tone="warning">
            Dün bitmeyen: {leftYesterday.map((r) => `${r.checklistName} (${r.checkedCount}/${r.totalCount})`).join(", ")}.{" "}
            <Link href={`/checklists?date=${yesterday}`} className="font-medium underline underline-offset-2">
              Düne bak
            </Link>
          </Alert>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-heading text-ink">{isToday ? "Bugünkü listeler" : formatDayLong(date)}</h2>
            <div className={cn("-my-1 flex items-center gap-1", isToday && "-mr-2.5")}>
              <ButtonLink href={`/checklists?date=${addDaysIso(date, -1)}`} variant="ghost" size="sm" leftIcon={<ChevronLeft />}>
                Önceki gün
              </ButtonLink>
              {!isToday && (
                <>
                  <ButtonLink href={`/checklists?date=${addDaysIso(date, 1)}`} variant="ghost" size="sm" rightIcon={<ChevronRight />}>
                    Sonraki gün
                  </ButtonLink>
                  <ButtonLink href="/checklists" variant="secondary" size="sm">
                    Bugün
                  </ButtonLink>
                </>
              )}
            </div>
          </div>

          {runs.length === 0 && (
            <EmptyState
              bordered
              compact
              icon={<ClipboardCheck />}
              title={isToday ? "Bugün açık liste yok" : "O gün liste açılmamış"}
              description={isToday ? "Tekrarlayan listeler ilk vardiyadan 1 saat önce kendiliğinden açılır." : undefined}
            />
          )}
          {runs.map((run) => (
            <ChecklistRunCard
              key={run.id}
              run={run}
              now={now}
              readOnly={!isToday}
              uploadingItemId={uploadingItemId}
              onSave={save}
              onCorrect={correct}
              onComment={comment}
              onPhoto={addPhoto}
              removing={removingId === run.id}
              onRemove={canEditTemplates ? () => void confirmRemoveRun(run.id, run.checklistName) : undefined}
            />
          ))}
        </section>

        {isToday && (
          <Card>
            <CardHeader title="Listelerin" divider />
            {checklists.length === 0 ? (
              <EmptyState
                compact
                icon={<ListPlus />}
                title="Henüz liste yok"
                description={canEditTemplates ? "Hazır açılış listesiyle başlayıp kendine göre düzelt." : "Listeleri yönetici hazırlar."}
                action={canEditTemplates ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button type="button" leftIcon={<Plus />} onClick={() => setForm({ editing: null })}>
                      Yeni liste
                    </Button>
                    {isOwner && <ButtonLink href="/hazir-kurulum" variant="secondary">Hazır kurulumu aç</ButtonLink>}
                  </div>
                ) : undefined}
              />
            ) : (
              <ul className="divide-y divide-line">
                {checklists.map((list) => {
                  const started = runs.some((r) => r.checklistId === list.id);
                  const meta = metaOr(CHECKLIST_TYPE, list.type);
                  const rate = doneRate(history, list.id);
                  const facts = [
                    repeatLabel(list.days),
                    list.days !== 0 && (list.positionName ?? "Bütün pozisyonlar"),
                    list.days !== 0 && list.dueTime && `Bitirme saati ${list.dueTime.slice(0, 5)}`,
                    branches.length > 1 && (list.branchName ?? "Bütün şubeler"),
                    `${list.items.length} madde`,
                    list.inLogbook && "Hijyen defterinde",
                  ].filter(Boolean);
                  return (
                    <li key={list.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                      <div className="min-w-0 flex-1 max-sm:basis-3/5">
                        <p className="truncate text-sm font-medium text-ink">{list.name}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted">{facts.join(" · ")}</p>
                        {rate && (
                          <p className="mt-0.5 text-xs tabular-nums text-muted">
                            Son 7 günde {rate.total} listeden {rate.done} tanesi bitti
                          </p>
                        )}
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <div className="flex items-center gap-1 max-sm:w-full">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<Play />}
                          loading={startingId === list.id}
                          disabled={started}
                          onClick={() => start(list.id)}
                        >
                          {started ? "Bugün açık" : "Şimdi başlat"}
                        </Button>
                        {list.canEdit && (
                          <>
                            <IconButton type="button" label={`${list.name}: düzenle`} onClick={() => setForm({ editing: list })}>
                              <Pencil />
                            </IconButton>
                            <IconButton type="button" label={`${list.name}: sil`} loading={deletingId === list.id} onClick={() => remove(list)}>
                              <Trash2 />
                            </IconButton>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>

      {form && (
        <ChecklistForm
          editing={form.editing}
          branches={branches}
          positions={positions}
          currentBranchId={branch.id}
          allBranches={allBranches}
          presets={presets}
          onSaved={() => { setForm(null); router.refresh(); }}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
