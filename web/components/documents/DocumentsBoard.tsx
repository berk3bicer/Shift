"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, FileCheck, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { ApiClientError, deleteDocumentType, markDocument, saveDocumentType } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/date";
import { SUGGESTED_TYPES, isLacking, stateText } from "@/lib/documents";
import { DocumentState, type DocumentBoardDto, type DocumentPersonDto, type DocumentStateDto, type DocumentTypeDto, type PositionDto } from "@/lib/types";
import {
  Alert, Button, Card, CardHeader, Checkbox, EmptyState, Field, IconButton, Input, Modal, ModalBody, ModalFooter,
  PageHeader, SegmentedControl, Select, useConfirm,
} from "@/components/ui";

type View = "team" | "types";
type Marking = { person: DocumentPersonDto; doc: DocumentStateDto };

// Kimin hangi belgesi eksik. Yalnız işletme sahibi açar; dosya yüklenmez.
export default function DocumentsBoard({ board, positions }: { board: DocumentBoardDto; positions: PositionDto[] }) {
  const router = useRouter();
  const [view, setView] = useState<View>("team");
  const [form, setForm] = useState<DocumentTypeDto | "new" | null>(null);
  const [marking, setMarking] = useState<Marking | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { types, people } = board;

  async function run(key: string, action: () => Promise<void>, fallback: string) {
    setBusy(key);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : fallback);
    } finally {
      setBusy(null);
    }
  }

  async function onDocument(person: DocumentPersonDto, doc: DocumentStateDto) {
    if (types.find((t) => t.id === doc.typeId)?.hasExpiry) return setMarking({ person, doc });
    const received = doc.state === DocumentState.Missing;
    if (!received && !(await confirm({
      title: "Belge eksik mi sayılsın?",
      description: `${person.name} için "${doc.name}" eksik görünür.`,
      confirmLabel: "Eksik say",
    }))) return;
    await run(person.userId + doc.typeId, () => markDocument({ userId: person.userId, typeId: doc.typeId, received, expiresOn: null }), "Kaydedilemedi. Tekrar dene.");
  }

  const addSuggested = () =>
    run("suggested", async () => {
      for (const t of SUGGESTED_TYPES.filter((s) => !types.some((x) => x.name === s.name)))
        await saveDocumentType({ id: null, name: t.name, positionId: null, hasExpiry: !!t.hasExpiry, warnOnSchedule: !!t.warnOnSchedule });
    }, "Liste eklenemedi. Tekrar dene.");

  async function removeType(t: DocumentTypeDto) {
    if (!(await confirm({
      title: "Belge listeden silinsin mi?",
      description: `"${t.name}" ve kimde olduğuna dair bütün işaretler kalıcı olarak silinir.`,
      confirmLabel: "Sil",
      tone: "danger",
    }))) return;
    await run(t.id, () => deleteDocumentType(t.id), "Belge silinemedi. Tekrar dene.");
  }

  return (
    <div>
      {confirmDialog}
      {form && (
        <TypeForm
          editing={form === "new" ? null : form}
          positions={positions}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); router.refresh(); }}
        />
      )}
      {marking && (
        <MarkModal
          {...marking}
          onClose={() => setMarking(null)}
          onSaved={() => { setMarking(null); router.refresh(); }}
        />
      )}
      <PageHeader
        keepDescription
        title="Belgeler"
        description="Kimin hangi belgesi eksik. Bu sayfayı yalnız sen görürsün."
        actions={types.length > 0 && <Button type="button" leftIcon={<Plus />} onClick={() => setForm("new")}>Belge ekle</Button>}
      >
        {types.length > 0 && (
          <SegmentedControl<View>
            label="Görünüm"
            value={view}
            onChange={setView}
            options={[{ value: "team", label: "Ekip" }, { value: "types", label: "İstenen belgeler", count: types.length }]}
          />
        )}
      </PageHeader>

      <div className="space-y-6">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        {types.length === 0 ? (
          <EmptyState
            bordered
            icon={<FileCheck />}
            title="Takip ettiğin belge yok"
            description="Sık istenen beş belgeyle başla, sonra kendine göre değiştir. Dosya yüklenmez, yalnız var mı yok mu işaretlenir."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" loading={busy === "suggested"} onClick={addSuggested}>Önerilen listeyle başla</Button>
                <Button type="button" variant="secondary" onClick={() => setForm("new")}>Kendim ekleyeyim</Button>
              </div>
            }
          />
        ) : view === "types" ? (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {types.map((t) => {
                const details = [t.positionName ?? "Bütün ekip", t.hasExpiry && "süresi takip edilir", t.warnOnSchedule && "eksikse çizelgede görünür"].filter(Boolean).join(", ");
                return (
                  <li key={t.id} className="flex items-center gap-2 py-3 pl-5 pr-3">
                    <p className="min-w-0 flex-1 text-sm font-medium text-ink">
                      {t.name}
                      <span className="block text-[13px] font-normal text-muted">{details}</span>
                    </p>
                    <IconButton type="button" label={`${t.name}: düzenle`} onClick={() => setForm(t)}><Pencil /></IconButton>
                    <IconButton type="button" label={`${t.name}: sil`} disabled={busy !== null} onClick={() => removeType(t)}><Trash2 /></IconButton>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">
              Hangi belgenin gerektiğini mali müşavirine sor. Sağlık raporu ve sabıka kaydı burada takip edilmez.
            </p>
          </Card>
        ) : people.length === 0 ? (
          <EmptyState bordered icon={<FileCheck />} title="Bu şubede ekip yok" description="Ekip sayfasından kişi eklediğinde burada görünür." />
        ) : (
          <Card className="overflow-hidden">
            <CardHeader divider title="Ekip" description="Belgeyi teslim alınca kutusuna dokun." />
            <div className="relative overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-subtle">
                    <th scope="col" className="sticky left-0 z-10 w-32 min-w-32 bg-subtle px-4 py-2.5 text-left text-xs font-medium text-muted sm:w-52 sm:min-w-52 sm:pl-5">Kişi</th>
                    {types.map((t) => {
                      const n = people.filter((p) => p.documents.some((d) => d.typeId === t.id && isLacking(d))).length;
                      return (
                        <th key={t.id} scope="col" className="min-w-32 border-l border-line px-2 py-2.5 text-center align-top text-[13px] font-medium leading-4 text-ink">
                          {t.name}
                          <span className={cn("mt-1 block text-xs font-normal", n > 0 ? "text-warning-ink" : "text-muted")}>{n > 0 ? `${n} kişide eksik` : "Tamam"}</span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {people.map((p) => {
                    const missing = p.documents.filter(isLacking).length;
                    return (
                      <tr key={p.userId}>
                        <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2 text-left font-normal sm:pl-5">
                          <span className="block font-medium text-ink">{p.name}</span>
                          <span className="block text-xs text-muted">{missing > 0 ? `${missing} belge eksik` : p.documents.length > 0 ? "Tamam" : "Belge istenmiyor"}</span>
                        </th>
                        {types.map((t) => {
                          const d = p.documents.find((x) => x.typeId === t.id);
                          if (!d)
                            return (
                              <td key={t.id} className="border-l border-line p-1 text-center text-faint">
                                <span aria-hidden="true" className="mx-auto block h-px w-2.5 bg-current" />
                                <span className="sr-only">İstenmiyor</span>
                              </td>
                            );
                          const s = stateText(d);
                          return (
                            <td key={t.id} className="border-l border-line p-1 text-center">
                              <button
                                type="button"
                                disabled={busy !== null}
                                aria-label={`${p.name}, ${d.name}: ${s.text}`}
                                title={s.text}
                                onClick={() => onDocument(p, d)}
                                className="group mx-auto flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 transition-colors hover:bg-subtle disabled:cursor-progress"
                              >
                                <span
                                  className={cn(
                                    "flex size-6 items-center justify-center rounded-md ring-1 ring-inset [&_svg]:size-4",
                                    d.state === DocumentState.Missing ? "bg-surface ring-line-strong group-hover:ring-line-hover"
                                      : d.state === DocumentState.Expired ? "bg-danger-soft text-danger-ink ring-danger/20"
                                      : d.state === DocumentState.Expiring ? "bg-warning-soft text-warning-ink ring-warning/25"
                                      : "bg-success-soft text-success-ink ring-success/20",
                                  )}
                                >
                                  {d.state === DocumentState.Ok ? <Check /> : d.state === DocumentState.Expiring ? <Clock /> : d.state === DocumentState.Expired ? <TriangleAlert /> : null}
                                </span>
                                {d.expiresOn && (
                                  <span className={cn("text-[11px] leading-4 tabular-nums", d.state === DocumentState.Expired ? "text-danger-ink" : d.state === DocumentState.Expiring ? "text-warning-ink" : "text-muted")}>
                                    {d.state === DocumentState.Expired ? "Doldu" : formatDate(d.expiresOn)}
                                  </span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function MarkModal({ person, doc, onClose, onSaved }: Marking & { onClose: () => void; onSaved: () => void }) {
  const [until, setUntil] = useState(doc.expiresOn ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = doc.state !== DocumentState.Missing;

  async function save(received: boolean) {
    setSaving(true);
    setError(null);
    try {
      await markDocument({ userId: person.userId, typeId: doc.typeId, received, expiresOn: received ? until || null : null });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title={doc.name} description={person.name} onClose={onClose} dismissible={!saving}>
      <form onSubmit={(e) => { e.preventDefault(); void save(true); }}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Son geçerlilik tarihi" htmlFor="doc-until" optional hint="30 gün kala sana ve belgenin sahibine bir kez haber gider.">
            <Input id="doc-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          {has ? (
            <Button type="button" variant="secondary" disabled={saving} onClick={() => save(false)}>Eksik say</Button>
          ) : (
            <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          )}
          <Button type="submit" loading={saving}>{has ? "Kaydet" : "Teslim alındı"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function TypeForm({
  editing,
  positions,
  onClose,
  onSaved,
}: {
  editing: DocumentTypeDto | null;
  positions: PositionDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [positionId, setPositionId] = useState(editing?.positionId ?? "");
  const [hasExpiry, setHasExpiry] = useState(editing?.hasExpiry ?? false);
  const [warnOnSchedule, setWarn] = useState(editing?.warnOnSchedule ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveDocumentType({ id: editing?.id ?? null, name: name.trim(), positionId: positionId || null, hasExpiry, warnOnSchedule });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Belge kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Belgeyi düzenle" : "Belge ekle"} onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Belgenin adı" htmlFor="doc-name">
            <Input id="doc-name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Kimden istenir" htmlFor="doc-position">
            <Select id="doc-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="">Bütün ekip</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
            <Checkbox className="mt-0.5" checked={hasExpiry} onChange={(e) => setHasExpiry(e.target.checked)} />
            <span>
              Süresini takip et
              <span className="block text-xs text-muted">Teslim alırken son tarih sorulur, 30 gün kala haber gider.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
            <Checkbox className="mt-0.5" checked={warnOnSchedule} onChange={(e) => setWarn(e.target.checked)} />
            <span>
              Eksikse çizelgede göster
              <span className="block text-xs text-muted">Çizelgeyi yapan yönetici ve kıdemli de bu belgenin kimde eksik olduğunu görür. Yayınlamayı durdurmaz.</span>
            </span>
          </label>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
