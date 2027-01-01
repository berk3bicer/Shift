"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Circle, ListChecks, Plus, Trash2 } from "lucide-react";
import {
  ApiClientError, addListStep, closeStaffList, deleteListStep, deleteStaffList, setLeavingOn, setListStep, startStaffList,
} from "@/lib/api-client";
import { formatInstantDate } from "@/lib/date";
import { listName, progressText, type Section } from "@/lib/person-page";
import { hasLeft } from "@/lib/roles";
import { StaffListKind, type StaffDto, type StaffListDto, type StaffListsDto, type StaffListStepDto } from "@/lib/types";
import { Alert, Button, Card, CardHeader, Checkbox, EmptyState, IconButton, Input, useConfirm } from "@/components/ui";

// Kişinin işe giriş ya da ayrılış listesi. Otomatik satırlar sistemden okunur, elle işaretlenmez.
export default function StaffListTab({ member, lists, canDocuments, onGo }: {
  member: StaffDto;
  lists: StaffListsDto;
  canDocuments: boolean;
  onGo: (section: Section) => void;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const open = lists.open;

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await action();
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "İşlem tamamlanamadı. Tekrar dene.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function close(list: StaffListDto) {
    const left = list.steps.filter((s) => !s.done).length;
    if (left > 0 && !(await confirm({
      title: "Liste kapatılsın mı?",
      description: `${left} iş tamamlanmadı. Kapanan liste geçmişte okunur, değiştirilemez.`,
      confirmLabel: "Kapat",
    }))) return;
    await run("close", () => closeStaffList(list.id));
  }

  async function remove(list: StaffListDto) {
    const exit = list.kind === StaffListKind.Exit && member.isActive;
    if (!(await confirm({
      title: exit ? "Ayrılmaktan vazgeçilsin mi?" : "Liste silinsin mi?",
      description: "Listedeki işaretler silinir.",
      confirmLabel: exit ? "Vazgeç, listeyi sil" : "Sil",
      cancelLabel: "Kalsın",
      tone: "danger",
    }))) return;
    await run("delete", () => deleteStaffList(list.id));
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2 || !open) return;
    if (await run("add", () => addListStep(open.id, title.trim()))) setTitle("");
  }

  const go = (step: StaffListStepDto) => {
    const link = "inline-flex min-h-11 items-center text-[13px] font-medium text-ink underline underline-offset-2";
    if (step.target === "payroll") return <Link href="/avans" className={link}>Avanslara git</Link>;
    if (step.target === "documents") return canDocuments ? <button type="button" onClick={() => onGo("belgeler")} className={link}>Belgelere git</button> : null;
    if (step.target === "info") return <button type="button" onClick={() => onGo("bilgiler")} className={link}>Bilgilere git</button>;
    return null;
  };

  const doneText = (s: StaffListStepDto) =>
    s.done && s.doneAt ? [s.doneByName, formatInstantDate(s.doneAt)].filter(Boolean).join(", ") : null;

  const exitKind = hasLeft(member) ? StaffListKind.Exit : StaffListKind.Entry;
  const complete = open?.steps.every((s) => s.done) ?? false;

  return (
    <div className="space-y-6">
      {confirmDialog}
      {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

      {!open ? (
        <EmptyState
          bordered
          icon={<ListChecks />}
          title={`Açık ${exitKind === StaffListKind.Exit ? "ayrılış" : "işe alıştırma"} listesi yok`}
          description={exitKind === StaffListKind.Exit
            ? "Ayrılan kişiyle yapılacakları buradan adım adım takip edersin."
            : "İşe yeni başlayan kişiyle yapılacakları (belge, teslim, eğitim gibi) buradan adım adım takip edersin."}
          action={<Button type="button" className="h-11!" loading={busy === "start"} onClick={() => void run("start", () => startStaffList(member.id, exitKind))}>Listeyi başlat</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader divider title={`${listName(open.kind)} listesi`} description={progressText(open.steps)} />
          {open.kind === StaffListKind.Exit && (
            <LeavingDay key={open.leavingOn ?? ""} list={open} busy={busy === "day"} onSave={(day) => void run("day", () => setLeavingOn(open.id, day))} />
          )}
          <ul className="divide-y divide-line">
            {open.steps.map((s) => (
              <li key={s.id ?? s.title} className="flex items-center gap-2 py-1.5 pl-5 pr-3">
                {s.auto ? (
                  <>
                    <span className={`flex size-11 shrink-0 items-center justify-center -ml-3 [&_svg]:size-4 ${s.done ? "text-success" : "text-faint"}`}>
                      {s.done ? <Check aria-hidden="true" /> : <Circle aria-hidden="true" />}
                      <span className="sr-only">{s.done ? "Tamam" : "Eksik"}</span>
                    </span>
                    <StepText step={s} meta={doneText(s)} />
                    {!s.done && go(s)}
                  </>
                ) : (
                  <>
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <span className="-ml-3 flex size-11 shrink-0 items-center justify-center">
                        <Checkbox checked={s.done} disabled={busy !== null} onChange={(e) => void run(s.id!, () => setListStep(s.id!, e.target.checked))} />
                      </span>
                      <StepText step={s} meta={doneText(s)} />
                    </label>
                    <IconButton type="button" label={`${s.title}: satırı sil`} className="size-11! text-faint!" disabled={busy !== null}
                      onClick={() => void run(s.id!, () => deleteListStep(s.id!))}>
                      <Trash2 />
                    </IconButton>
                  </>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={add} className="flex gap-2 border-t border-line px-5 py-3">
            <Input aria-label="Bu kişiye özel iş" placeholder="Bu kişiye özel iş ekle" minLength={2} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Button type="submit" variant="secondary" leftIcon={<Plus />} loading={busy === "add"} disabled={title.trim().length < 2}>Ekle</Button>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
            <Button type="button" variant="ghost" className="h-11! sm:-ml-3" disabled={busy !== null} onClick={() => void remove(open)}>
              {open.kind === StaffListKind.Exit && member.isActive ? "Ayrılmaktan vazgeç" : "Listeyi sil"}
            </Button>
            <Button type="button" variant={complete ? "primary" : "secondary"} className="h-11!" loading={busy === "close"} disabled={busy !== null} onClick={() => void close(open)}>
              Listeyi kapat
            </Button>
          </div>
        </Card>
      )}

      {lists.closed.length > 0 && (
        <Card>
          <CardHeader divider title="Kapanan listeler" />
          <ul className="divide-y divide-line">
            {lists.closed.map((l) => (
              <li key={l.id} className="px-5 py-1">
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm text-ink">
                    <span>
                      {listName(l.kind)} listesi
                      <span className="block text-xs text-muted">{[l.closedAt && `${formatInstantDate(l.closedAt)} günü kapatıldı`, l.closedByName].filter(Boolean).join(", ")}</span>
                    </span>
                  </summary>
                  <ul className="space-y-1.5 pb-2 text-[13px]">
                    {l.steps.map((s) => (
                      <li key={s.id ?? s.title} className={s.done ? "text-ink-soft" : "text-muted"}>
                        {s.title}: {s.done ? doneText(s) ?? "tamam" : "tamamlanmadı"}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function StepText({ step, meta }: { step: StaffListStepDto; meta: string | null }) {
  return (
    <span className="min-w-0 flex-1 py-1 text-sm wrap-anywhere text-ink">
      {step.title}
      {step.note && !step.done && <span className="block text-xs text-muted">{step.note}</span>}
      {meta && <span className="block text-xs text-muted">{meta}</span>}
    </span>
  );
}

function LeavingDay({ list, busy, onSave }: { list: StaffListDto; busy: boolean; onSave: (day: string | null) => void }) {
  const [day, setDay] = useState(list.leavingOn ?? "");
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSave(day || null); }}
      className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3"
    >
      <label htmlFor="leaving-on" className="text-sm text-ink">Son gün</label>
      <Input id="leaving-on" type="date" value={day} onChange={(e) => setDay(e.target.value)} className="w-44!" />
      {day !== (list.leavingOn ?? "") && <Button type="submit" variant="secondary" loading={busy}>Kaydet</Button>}
      {!day && list.leavingOn === null && <span className="w-full text-xs text-muted">Henüz belli değilse boş kalsın.</span>}
    </form>
  );
}
