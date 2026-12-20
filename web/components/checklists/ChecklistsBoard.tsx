"use client";

import { useState, useEffect } from "react";
import type { ChecklistDto, ChecklistRunDto, ChecklistRunItemDto, BranchDto } from "@/lib/types";
import { startChecklistRun, checkChecklistItem, createChecklist, deleteChecklist, updateChecklist, uploadPhoto } from "@/lib/api-client";
import { Play, Plus, X, ListPlus, Trash2, Pencil, Camera, ClipboardCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Alert, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, IconButton, Input, Modal,
  ModalBody, ModalFooter, PageHeader, Select, Spinner, useConfirm,
} from "@/components/ui";
import type { BadgeTone } from "@/components/ui";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

export default function ChecklistsBoard({
  checklists,
  initialRuns,
  branch,
  runDate
}: {
  checklists: ChecklistDto[];
  initialRuns: ChecklistRunDto[];
  branch: BranchDto;
  runDate: string;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();

  // Optimistic UX için local state, ama prop değişince (router.refresh sonrası server
  // taze veriyle render eder) DB gerçeğine RESYNC ederiz — useState tek başına ilk
  // mount'tan sonra prop'u yok sayardı (bayatlama). Kaynak nihai olarak DB.
  const [runs, setRuns] = useState<ChecklistRunDto[]>(initialRuns);
  const [localChecklists, setLocalChecklists] = useState<ChecklistDto[]>(checklists);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- bilinçli: router.refresh sonrası sunucu verisine resync
  useEffect(() => { setRuns(initialRuns); }, [initialRuns]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- bilinçli resync
  useEffect(() => { setLocalChecklists(checklists); }, [checklists]);

  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingRunItemId, setUploadingRunItemId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplType, setTplType] = useState<number>(0);
  const [tplItems, setTplItems] = useState<{ id: string; text: string }[]>([
    { id: "1", text: "" }
  ]);

  const flashError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 3000);
  };

  // Çalıştırma başlat: sahte optimistic YOK. Gerçek uç → router.refresh → DB'den oku.
  const handleStartRun = async (checklistId: string) => {
    if (isStarting) return;
    setError(null);
    setIsStarting(checklistId);
    try {
      await startChecklistRun({ branchId: branch.id, checklistId, runDate });
      router.refresh(); // yeni run + maddeleri DB'den gelir
    } catch (err) {
      flashError(errMsg(err) || "Başlatılamadı");
    } finally {
      setIsStarting(null);
    }
  };

  // Madde işaretle: optimistic flip (snappy) + gerçek uç; başarıda DB'den tazele
  // (kim/ne zaman + tamamlanma damgası gerçek gelsin), hatada geri al.
  const handleToggleCheck = async (runId: string, item: ChecklistRunItemDto) => {
    const newIsChecked = !item.isChecked;
    const previousRuns = runs;

    setRuns(prev => prev.map(r => {
      if (r.id !== runId) return r;
      const items = r.items.map(i => i.id === item.id ? { ...i, isChecked: newIsChecked } : i);
      const allChecked = items.every(i => i.isChecked);
      return { ...r, items, completedAt: allChecked ? new Date().toISOString() : null };
    }));

    try {
      await checkChecklistItem(runId, item.id, newIsChecked);
      router.refresh();
    } catch (err) {
      setRuns(previousRuns); // rollback
      flashError(errMsg(err) || "İşaretlenemedi");
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = tplItems.map(i => i.text.trim()).filter(t => t !== "");
    if (items.length === 0) {
      flashError("En az bir madde yaz.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      // Backend madde metinlerini string[] bekler (sıra = indeks).
      const payload = { name: tplName, type: tplType, items };
      if (editingId) {
        await updateChecklist(editingId, payload);
      } else {
        await createChecklist(payload);
      }
      handleCloseModal();
      router.refresh(); // şablon listesi DB'den tazelensin
    } catch (err) {
      flashError(errMsg(err) || "İşlem başarısız oldu");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setTplName("");
    setTplType(0);
    setTplItems([{ id: "1", text: "" }]);
    setIsModalOpen(true);
  };

  const openEditModal = (checklist: ChecklistDto) => {
    setEditingId(checklist.id);
    setTplName(checklist.name);
    setTplType(checklist.type);
    setTplItems(checklist.items.map(i => ({ id: Math.random().toString(), text: i.text })));
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleDeleteTemplate = async (id: string) => {
    const ok = await confirm({
      title: "Şablonu sil",
      description: "Geçmiş çalıştırmalar etkilenmez.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;

    const removedIndex = localChecklists.findIndex(c => c.id === id);
    const removed = localChecklists[removedIndex];
    setLocalChecklists(prev => prev.filter(c => c.id !== id)); // optimistic

    try {
      await deleteChecklist(id);
      router.refresh();
    } catch (err) {
      if (removed) {
        setLocalChecklists(prev => {
          if (prev.some(c => c.id === removed.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(removedIndex, next.length), 0, removed);
          return next;
        }); // rollback
      }
      flashError(errMsg(err) || "Şablon silinemedi");
    }
  };

  // Foto kanıt: uploadPhoto presigned+confirm ile Attachment'ı DB'ye YAZAR. Sonra
  // router.refresh → run detayı attachments[]'i presigned URL ile geri okur (reload'da
  // kalıcı). Anlık önizleme için dönen objectURL'i optimistic ekleriz.
  const handlePhotoUpload = async (runId: string, item: ChecklistRunItemDto, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingRunItemId(item.id);
    try {
      const previewUrl = await uploadPhoto(file, "checklist", item.id);
      setRuns(prev => prev.map(r => r.id === runId ? {
        ...r,
        items: r.items.map(i => i.id === item.id
          ? { ...i, attachments: [...i.attachments, { id: "temp-" + Date.now(), fileName: file.name, contentType: file.type, downloadUrl: previewUrl }] }
          : i)
      } : r));
      router.refresh(); // kalıcı presigned URL ile resync
    } catch {
      flashError("Fotoğraf yüklenemedi.");
    } finally {
      setUploadingRunItemId(null);
      e.target.value = '';
    }
  };

  const TYPE_META: Record<number, { label: string; tone: BadgeTone }> = {
    0: { label: "Açılış", tone: "accent" },
    1: { label: "Kapanış", tone: "info" },
    2: { label: "Özel", tone: "neutral" },
  };
  const typeMeta = (t: number) => TYPE_META[t] ?? TYPE_META[2];
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Kontrol Listeleri"
        description="Açılış ve kapanış kontrollerini şablonla, günlük ilerlemeyi takip et."
        actions={
          <Button type="button" leftIcon={<ListPlus />} onClick={openCreateModal}>
            Şablon oluştur
          </Button>
        }
      />

      <div className="space-y-6">
        {error && (
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <section className="space-y-3">
          <h2 className="text-heading text-ink">Bugünkü listeler</h2>

          {runs.length === 0 && (
            <EmptyState
              bordered
              compact
              icon={<ClipboardCheck />}
              title="Bugün liste başlatılmadı"
              description="Aşağıdaki şablonlardan birini başlat."
            />
          )}

          {runs.map((run) => {
            const isCompleted = !!run.completedAt;
            const checked = run.items.filter((i) => i.isChecked).length;
            const total = run.items.length;
            const progress = total ? Math.round((checked / total) * 100) : 0;
            const meta = typeMeta(run.type);

            return (
              <Card key={run.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                  <h3 className="min-w-0 flex-1 text-sm font-medium text-ink">{run.checklistName}</h3>
                  <div className="flex w-full items-center gap-2.5 sm:w-52">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                      <div
                        className="h-full rounded-full bg-success transition-[width] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="text-xs tabular-nums text-muted">
                      {checked}/{total}
                    </span>
                  </div>
                  {isCompleted ? (
                    <Badge tone="success" dot>
                      Tamamlandı{run.completedByUserName ? ` · ${run.completedByUserName}` : ""}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted">
                      {timeOf(run.startedAt)}
                      {run.startedByUserName ? ` · ${run.startedByUserName}` : ""}
                    </span>
                  )}
                </div>

                <ul className="divide-y divide-line border-t border-line">
                  {run.items.map((item) => (
                    <li key={item.id} className="px-5 py-3">
                      <div className="flex items-start gap-3">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                          <Checkbox
                            className="mt-0.5"
                            checked={item.isChecked}
                            onChange={() => handleToggleCheck(run.id, item)}
                          />
                          <span className="min-w-0">
                            <span
                              data-on={item.isChecked}
                              className={`ui-strike inline text-sm ${item.isChecked ? "text-muted" : "text-ink"}`}
                            >
                              {item.text}
                            </span>
                            {item.isChecked && item.checkedByUserName && (
                              <span className="mt-0.5 block text-xs text-muted">
                                {item.checkedByUserName}
                                {item.checkedAt && ` · ${timeOf(item.checkedAt)}`}
                              </span>
                            )}
                          </span>
                        </label>

                        {uploadingRunItemId === item.id ? (
                          <span className="flex size-8 items-center justify-center">
                            <Spinner />
                          </span>
                        ) : (
                          <label
                            className="focus-within:ring-2 focus-within:ring-accent/60 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink"
                            title="Kanıt fotoğrafı yükle"
                          >
                            <Camera className="size-4" />
                            <span className="sr-only">Kanıt fotoğrafı yükle</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => handlePhotoUpload(run.id, item, e)}
                            />
                          </label>
                        )}
                      </div>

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
                              <img src={att.downloadUrl} alt="Kontrol kanıtı" className="h-20 w-full object-cover" />
                            </a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </section>

        <Card>
          <CardHeader title="Şablonlar" description="Bir şablonu günde bir kez başlatabilirsin." divider />
          {localChecklists.length === 0 ? (
            <EmptyState
              compact
              icon={<ListPlus />}
              title="Henüz şablon yok"
              description="İlk şablonu oluşturarak başla."
              action={
                <Button type="button" leftIcon={<Plus />} onClick={openCreateModal}>
                  Şablon oluştur
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {localChecklists.map((checklist) => {
                const hasRunToday = runs.some((r) => r.checklistId === checklist.id);
                const meta = typeMeta(checklist.type);
                return (
                  <li key={checklist.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{checklist.name}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">{checklist.items.length} madde</p>
                    </div>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Play />}
                        loading={isStarting === checklist.id}
                        disabled={hasRunToday}
                        onClick={() => handleStartRun(checklist.id)}
                      >
                        {hasRunToday ? "Bugün başlatıldı" : "Başlat"}
                      </Button>
                      <IconButton type="button" label="Şablonu düzenle" onClick={() => openEditModal(checklist)}>
                        <Pencil />
                      </IconButton>
                      <IconButton type="button" label="Şablonu sil" onClick={() => handleDeleteTemplate(checklist.id)}>
                        <Trash2 />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {isModalOpen && (
        <Modal
          title={editingId ? "Şablonu düzenle" : "Şablon oluştur"}
          size="lg"
          onClose={handleCloseModal}
        >
          <form onSubmit={handleCreateTemplate} className="flex min-h-0 flex-1 flex-col">
            <ModalBody>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Şablon adı" htmlFor="tpl-name">
                  <Input
                    id="tpl-name"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Örn: Haftalık depo sayımı"
                  />
                </Field>
                <Field label="Tür" htmlFor="tpl-type">
                  <Select id="tpl-type" value={tplType} onChange={(e) => setTplType(Number(e.target.value))}>
                    <option value={0}>Açılış listesi</option>
                    <option value={1}>Kapanış listesi</option>
                    <option value={2}>Özel liste</option>
                  </Select>
                </Field>
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-medium text-ink-soft">Maddeler</p>
                {tplItems.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <span className="w-5 text-right text-xs tabular-nums text-faint">{index + 1}</span>
                    <Input
                      required
                      aria-label={`Madde ${index + 1}`}
                      value={item.text}
                      onChange={(e) => {
                        const updated = [...tplItems];
                        updated[index].text = e.target.value;
                        setTplItems(updated);
                      }}
                      placeholder="Madde metni"
                    />
                    {tplItems.length > 1 && (
                      <IconButton
                        type="button"
                        size="sm"
                        label="Maddeyi sil"
                        onClick={() => setTplItems(tplItems.filter((i) => i.id !== item.id))}
                      >
                        <X />
                      </IconButton>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Plus />}
                  onClick={() => setTplItems([...tplItems, { id: Math.random().toString(), text: "" }])}
                >
                  Madde ekle
                </Button>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={handleCloseModal}>
                Vazgeç
              </Button>
              <Button type="submit" loading={isSubmitting}>
                Kaydet
              </Button>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </div>
  );
}
