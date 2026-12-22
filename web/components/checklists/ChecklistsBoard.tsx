"use client";

import { useState, useEffect } from "react";
import type { ChecklistDto, ChecklistRunDto, BranchDto } from "@/lib/types";
import { createChecklist, deleteChecklist, updateChecklist } from "@/lib/api-client";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { Play, Plus, X, ListPlus, Trash2, Pencil, ClipboardCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Alert, Badge, Button, Card, CardHeader, EmptyState, Field, IconButton, Input, Modal,
  ModalBody, ModalFooter, PageHeader, Select, useConfirm,
} from "@/components/ui";
import ChecklistRunCard from "./ChecklistRunCard";
import { useChecklistRuns } from "./useChecklistRuns";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

export default function ChecklistsBoard({
  checklists,
  initialRuns,
  branch,
  runDate,
  canEditTemplates,
}: {
  checklists: ChecklistDto[];
  initialRuns: ChecklistRunDto[];
  branch: BranchDto;
  runDate: string;
  canEditTemplates: boolean;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();

  // Optimistic UX için local state, ama prop değişince (router.refresh sonrası server
  // taze veriyle render eder) DB gerçeğine RESYNC ederiz — useState tek başına ilk
  // mount'tan sonra prop'u yok sayardı (bayatlama). Kaynak nihai olarak DB.
  const [localChecklists, setLocalChecklists] = useState<ChecklistDto[]>(checklists);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- bilinçli resync
  useEffect(() => { setLocalChecklists(checklists); }, [checklists]);

  const { runs, error, setError, flashError, startingId, start, uploadingItemId, toggle, addPhoto } =
    useChecklistRuns(initialRuns, branch.id, runDate);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplType, setTplType] = useState<number>(0);
  const [tplItems, setTplItems] = useState<{ id: string; text: string }[]>([
    { id: "1", text: "" }
  ]);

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

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Kontrol Listeleri"
        description="Açılış ve kapanış kontrollerini şablonla, günlük ilerlemeyi takip et."
        actions={canEditTemplates ? (
          <Button type="button" leftIcon={<ListPlus />} onClick={openCreateModal}>
            Şablon oluştur
          </Button>
        ) : undefined}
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

          {runs.map((run) => (
            <ChecklistRunCard
              key={run.id}
              run={run}
              uploadingItemId={uploadingItemId}
              onToggle={toggle}
              onPhoto={addPhoto}
            />
          ))}
        </section>

        <Card>
          <CardHeader title="Şablonlar" description="Bir şablonu günde bir kez başlatabilirsin." divider />
          {localChecklists.length === 0 ? (
            <EmptyState
              compact
              icon={<ListPlus />}
              title="Henüz şablon yok"
              description={canEditTemplates ? "İlk şablonu oluşturarak başla." : "Şablonları yönetici oluşturur."}
              action={canEditTemplates ? (
                <Button type="button" leftIcon={<Plus />} onClick={openCreateModal}>
                  Şablon oluştur
                </Button>
              ) : undefined}
            />
          ) : (
            <ul className="divide-y divide-line">
              {localChecklists.map((checklist) => {
                const hasRunToday = runs.some((r) => r.checklistId === checklist.id);
                const meta = metaOr(CHECKLIST_TYPE, checklist.type);
                return (
                  <li key={checklist.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <div className="min-w-0 flex-1 max-sm:basis-3/5">
                      <p className="truncate text-sm font-medium text-ink">{checklist.name}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">{checklist.items.length} madde</p>
                    </div>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <div className="flex items-center gap-1 max-sm:w-full">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Play />}
                        loading={startingId === checklist.id}
                        disabled={hasRunToday}
                        onClick={() => start(checklist.id)}
                      >
                        {hasRunToday ? "Bugün başlatıldı" : "Başlat"}
                      </Button>
                      {canEditTemplates && (<>
                      <IconButton type="button" label="Şablonu düzenle" onClick={() => openEditModal(checklist)}>
                        <Pencil />
                      </IconButton>
                      <IconButton type="button" label="Şablonu sil" onClick={() => handleDeleteTemplate(checklist.id)}>
                        <Trash2 />
                      </IconButton>
                      </>)}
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
