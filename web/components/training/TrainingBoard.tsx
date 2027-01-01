"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, GraduationCap, Hand, Pencil, Plus, Trash2 } from "lucide-react";
import { ApiClientError, approveTraining, deleteTrainingCard } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatInstantDate, todayIso } from "@/lib/date";
import { PLAN_DAYS, cardsFor, dayNo, knowersOf, newcomerProgress } from "@/lib/training";
import type { BranchDto, PositionDto, SectorPackDto, TrainingBoardDto, TrainingCardDto, TrainingPersonDto } from "@/lib/types";
import { Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, IconButton, Modal, ModalBody, PageHeader, SegmentedControl, useConfirm } from "@/components/ui";
import CardBody from "./CardBody";
import CardForm from "./CardForm";

type View = "table" | "cards";

export default function TrainingBoard({
  board,
  branch,
  branches,
  positions,
  canEdit,
  allBranches,
  presets,
}: {
  board: TrainingBoardDto;
  branch: BranchDto;
  branches: BranchDto[];
  positions: PositionDto[];
  canEdit: boolean;
  allBranches: boolean;
  presets: SectorPackDto["cards"];
}) {
  const router = useRouter();
  const [people, setPeople] = useState(board.people);
  const [seen, setSeen] = useState(board);
  if (seen !== board) {
    setSeen(board);
    setPeople(board.people);
  }
  const [view, setView] = useState<View>("table");
  const [form, setForm] = useState<TrainingCardDto | "new" | null>(null);
  const [reading, setReading] = useState<TrainingCardDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { cards } = board;
  const today = todayIso();
  const newcomers = people.filter((p) => dayNo(p.startedOn, today) <= PLAN_DAYS && cardsFor(cards, p.positionId).length > 0);
  const waiting = people.flatMap((p) =>
    p.marks.filter((m) => m.readyAt && !m.approvedAt).map((m) => ({ person: p, card: cards.find((c) => c.id === m.cardId)! })));
  const canChange = (c: TrainingCardDto) => canEdit && (allBranches || c.branchId !== null);

  async function mark(person: TrainingPersonDto, card: TrainingCardDto, approved: boolean) {
    if (!approved && !(await confirm({
      title: "Onay geri alınsın mı?",
      description: `${person.name} için "${card.title}" yeniden öğrenilecek işler arasına döner.`,
      confirmLabel: "Geri al",
    }))) return;
    setBusy(person.userId + card.id);
    setError(null);
    try {
      await approveTraining(card.id, person.userId, approved);
      setPeople((cur) => cur.map((p) => p.userId !== person.userId ? p : {
        ...p,
        marks: [...p.marks.filter((m) => m.cardId !== card.id),
          ...(approved ? [{ cardId: card.id, readyAt: p.marks.find((m) => m.cardId === card.id)?.readyAt ?? null, approvedAt: new Date().toISOString(), approvedBy: null }] : [])],
      }));
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Onay kaydedilemedi. Tekrar dene.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(card: TrainingCardDto) {
    if (!(await confirm({
      title: "Kart silinsin mi?",
      description: `"${card.title}" kartı ve beceri tablosundaki sütunu kalkar.`,
      confirmLabel: "Sil",
      tone: "danger",
    }))) return;
    try {
      await deleteTrainingCard(card.id);
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kart silinemedi. Tekrar dene.");
    }
  }

  const newButton = canEdit && (
    <Button type="button" leftIcon={<Plus />} onClick={() => setForm("new")}>Yeni kart</Button>
  );

  return (
    <div>
      {confirmDialog}
      {form && (
        <CardForm
          editing={form === "new" ? null : form}
          branch={branch}
          branches={branches}
          positions={positions}
          allBranches={allBranches}
          presets={presets}
          onClose={() => { setForm(null); router.refresh(); }}
          onSaved={() => { setForm(null); router.refresh(); }}
        />
      )}
      {reading && (
        <Modal title={reading.title} description={reading.positionName ?? "Bütün ekip"} size="lg" onClose={() => setReading(null)}>
          <ModalBody><CardBody card={reading} /></ModalBody>
        </Modal>
      )}
      <PageHeader title="Eğitim ve Beceri" description="İşi anlatan kartlar ve kimin neyi yapabildiği." actions={cards.length > 0 && newButton}>
        {cards.length > 0 && (
          <SegmentedControl<View>
            label="Görünüm"
            value={view}
            onChange={setView}
            options={[{ value: "table", label: "Kim ne biliyor" }, { value: "cards", label: "Kartlar", count: cards.length }]}
          />
        )}
      </PageHeader>

      <div className="space-y-6">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

        {cards.length === 0 ? (
          <EmptyState
            bordered
            icon={<GraduationCap />}
            title="Henüz eğitim kartı yok"
            description={canEdit ? "Tek işi birkaç adımda anlat. Hazır örneklerden başlayıp kendine göre düzeltebilirsin." : "Yöneticin kart ekleyince burada görünür."}
            action={newButton || undefined}
          />
        ) : view === "cards" ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((c) => (
              <li key={c.id}>
                <Card className="flex h-full flex-col p-5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-heading text-ink">{c.title}</h2>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {c.positionName ?? "Bütün ekip"}
                        {c.day && `, ${c.day}. gün`}
                        {branches.length > 1 && `, ${c.branchId ? "bu şube" : "bütün şubeler"}`}
                      </p>
                    </div>
                    {canChange(c) && (
                      <div className="-mr-1.5 -mt-1 flex shrink-0">
                        <IconButton type="button" size="sm" label={`${c.title}: düzenle`} onClick={() => setForm(c)}><Pencil /></IconButton>
                        <IconButton type="button" size="sm" label={`${c.title}: sil`} onClick={() => remove(c)}><Trash2 /></IconButton>
                      </div>
                    )}
                  </div>
                  <ol className="mt-3 flex-1 space-y-1 text-sm text-ink-soft">
                    {c.steps.slice(0, 3).map((s, i) => <li key={i} className="truncate">{i + 1}. {s}</li>)}
                  </ol>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setReading(c)}>
                      Kartı aç
                    </Button>
                    <span className="text-xs text-muted">
                      {[`${c.steps.length} adım`, c.photos.length > 0 && `${c.photos.length} fotoğraf`, c.videoUrl && "video"].filter(Boolean).join(", ")}
                    </span>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <>
            {(waiting.length > 0 || newcomers.length > 0) && (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                {waiting.length > 0 && (
                  <Card className="overflow-hidden">
                    <CardHeader divider title="Göstermeye hazır" description="İşi yaptır, olduysa onayla." />
                    <ul className="divide-y divide-line">
                      {waiting.map(({ person, card }) => (
                        <li key={person.userId + card.id} className="flex items-center gap-3 px-5 py-3.5">
                          <Avatar name={person.name} />
                          <p className="min-w-0 flex-1 text-sm">
                            <span className="block font-medium text-ink">{person.name}</span>
                            <span className="block text-muted">{card.title}</span>
                          </p>
                          {person.canMark && (
                            <Button type="button" size="sm" loading={busy === person.userId + card.id} aria-label={`${person.name}, ${card.title}: yaptı`} onClick={() => mark(person, card, true)}>
                              Yaptı
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
                {newcomers.length > 0 && (
                  <Card className="overflow-hidden">
                    <CardHeader divider title="Yeni başlayanlar" description="İlk iki haftanın planı." />
                    <ul className="divide-y divide-line">
                      {newcomers.map((p) => {
                        const n = newcomerProgress(p, cards, today);
                        return (
                          <li key={p.userId} className="px-5 py-3.5">
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="font-medium text-ink">{p.name}</span>
                              <span className="shrink-0 tabular-nums text-muted">{n.day}. gün, {n.done}/{n.total} iş</span>
                            </div>
                            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                              <div className="h-full rounded-full bg-accent" style={{ width: `${(n.done / n.total) * 100}%` }} />
                            </div>
                            <p className="mt-2 text-[13px] text-muted">
                              {n.due.length > 0 ? `Sırada: ${n.due.map((c) => c.title).join(", ")}` : n.done === n.total ? "Bütün işleri öğrendi." : "Bugüne kadarki işler tamam."}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </div>
            )}

            <Card className="overflow-hidden">
              <CardHeader divider title="Kim ne biliyor" description="Kutuya dokunup onay ver. Eski ekibin bildiklerini baştan işaretleyebilirsin." />
              {people.length === 0 ? (
                <EmptyState compact icon={<GraduationCap />} title="Bu şubede ekip yok" description="Ekip sayfasından kişi eklediğinde burada görünür." />
              ) : (
                <div className="relative overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-line bg-subtle">
                        <th scope="col" className="sticky left-0 z-10 w-32 min-w-32 bg-subtle px-4 py-2.5 text-left text-xs font-medium text-muted sm:w-52 sm:min-w-52 sm:pl-5">Kişi</th>
                        {cards.map((c) => {
                          const n = knowersOf(people, c.id).length;
                          return (
                            <th key={c.id} scope="col" className="min-w-28 border-l border-line px-2 py-2.5 text-center align-top font-medium touch:pt-0">
                              <button type="button" onClick={() => setReading(c)} className="text-[13px] leading-4 text-ink underline-offset-2 hover:underline touch:flex touch:min-h-11 touch:w-full touch:items-center touch:justify-center">{c.title}</button>
                              <span className={cn("mt-1 block text-xs font-normal touch:mt-0", n <= 1 ? "text-warning-ink" : "text-muted")}>
                                {n === 0 ? "Bilen yok" : n === 1 ? "Tek kişi biliyor" : `${n} kişi biliyor`}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {people.map((p) => (
                        <tr key={p.userId}>
                          <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2 text-left font-normal sm:pl-5">
                            <span className="block font-medium text-ink">{p.name}</span>
                            <span className="block text-xs text-muted">{p.positionName ?? "Pozisyonu yok"}</span>
                          </th>
                          {cards.map((c) => {
                            const m = p.marks.find((x) => x.cardId === c.id);
                            const done = !!m?.approvedAt;
                            const ready = !done && !!m?.readyAt;
                            const expected = !c.positionId || c.positionId === p.positionId;
                            const state = done
                              ? `onaylı${m?.approvedBy ? `, ${m.approvedBy}` : ""}, ${formatInstantDate(m!.approvedAt!)}`
                              : ready ? "göstermeye hazır" : expected ? "henüz öğrenmedi" : "kendi pozisyonunun işi değil";
                            return (
                              <td key={c.id} className="border-l border-line p-1 text-center">
                                <button
                                  type="button"
                                  disabled={!p.canMark || busy === p.userId + c.id}
                                  aria-pressed={done}
                                  aria-label={`${p.name}, ${c.title}: ${state}`}
                                  title={state.charAt(0).toLocaleUpperCase("tr") + state.slice(1)}
                                  onClick={() => mark(p, c, !done)}
                                  className="group mx-auto flex size-11 items-center justify-center rounded-lg transition-colors enabled:hover:bg-subtle disabled:cursor-default"
                                >
                                  <span
                                    className={cn(
                                      "flex size-6 items-center justify-center rounded-md [&_svg]:size-4",
                                      done ? "bg-success-soft text-success-ink ring-1 ring-inset ring-success/20"
                                        : ready ? "bg-warning-soft text-warning-ink ring-1 ring-inset ring-warning/25"
                                        : expected ? "border border-line-strong bg-surface group-enabled:group-hover:border-line-hover"
                                        : "text-faint",
                                    )}
                                  >
                                    {done ? <Check /> : ready ? <Hand /> : expected ? null : <span className="h-px w-2.5 bg-current" />}
                                  </span>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 text-xs text-muted">
                <Badge tone="success" icon={<Check />}>Yapabiliyor</Badge>
                <Badge tone="warning" icon={<Hand />}>Göstermeye hazır</Badge>
                <span>Boş kutu henüz öğrenmediğini, çizgi o işin kişinin pozisyonunda beklenmediğini gösterir.</span>
              </p>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
