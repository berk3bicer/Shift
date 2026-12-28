"use client";

import { useState } from "react";
import type { AnnouncementDto, BranchDto } from "@/lib/types";
import { createAnnouncement, deleteAnnouncement, updateAnnouncement } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import {
  ActionMenu, Alert, Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, ModalBody, ModalFooter,
  PageHeader, Select, Textarea, useConfirm,
} from "@/components/ui";
import { formatInstant } from "@/lib/date";

import { useDropQuery } from "@/lib/useDropQuery";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

export default function AnnouncementsBoard({
  initialAnnouncements,
  branch,
  currentUserId,
  canAnnounce,
  openNew = false,
}: {
  openNew?: boolean; // ana sayfadaki kısayoldan gelince pencere açık başlar
  initialAnnouncements: AnnouncementDto[];
  branch: BranchDto;
  currentUserId: string;
  canAnnounce: boolean;
}) {
  const router = useRouter();
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>(initialAnnouncements);
  // router.refresh() yeni liste getirir; useState(initial) güncellenmediği için elle eşitle.
  const [seenInitial, setSeenInitial] = useState(initialAnnouncements);
  if (seenInitial !== initialAnnouncements) {
    setSeenInitial(initialAnnouncements);
    setAnnouncements(initialAnnouncements);
  }
  const [isModalOpen, setIsModalOpen] = useState(openNew);
  useDropQuery(openNew);
  
  // Form state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [targetRole, setTargetRole] = useState<number | "all">("all");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { confirm, confirmDialog } = useConfirm();
  const [editing, setEditing] = useState<AnnouncementDto | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function remove(a: AnnouncementDto) {
    const ok = await confirm({
      title: "Duyuru silinsin mi?",
      description: `"${a.title}" herkesin duyurularından ve bildirimlerinden kalkar.`,
      confirmLabel: "Duyuruyu sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusyId(a.id);
    setError(null);
    try {
      await deleteAnnouncement(a.id);
      setAnnouncements((prev) => prev.filter((x) => x.id !== a.id));
    } catch (err) {
      setError(errMsg(err) || "Duyuru silinemedi.");
    } finally {
      setBusyId(null);
      router.refresh();
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || busyId || !editing.title.trim() || !editing.body.trim()) return;
    setBusyId(editing.id);
    setError(null);
    try {
      await updateAnnouncement(editing.id, { title: editing.title.trim(), body: editing.body.trim() });
    } catch (err) {
      setError(errMsg(err) || "Duyuru kaydedilemedi.");
    } finally {
      setEditing(null);
      setBusyId(null);
      router.refresh();
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setIsSubmitting(true);
    setError(null);

    const roleVal = targetRole === "all" ? null : Number(targetRole);

    const tempId = "mock-ann-" + Date.now();
    const newAnn: AnnouncementDto = {
      id: tempId,
      title: title.trim(),
      body: content.trim(),
      branchId: branch.id,
      targetRole: roleVal,
      createdByUserId: currentUserId,
      createdByUserName: "Sen",
      createdAt: new Date().toISOString(),
      updatedAt: null,
      canEdit: false, // sunucudaki kayıt gelene kadar
    };

    // Optimistic Update
    setAnnouncements(prev => [newAnn, ...prev]);
    setIsModalOpen(false);

    try {
      await createAnnouncement({
        branchId: branch.id,
        title: newAnn.title,
        body: newAnn.body,
        targetRole: roleVal
      });
      setTitle("");
      setContent("");
      setTargetRole("all");

      router.refresh();
    } catch (err) {
      setError(errMsg(err) || "Duyuru paylaşılamadı");
      setAnnouncements(prev => prev.filter(a => a.id !== tempId)); // Rollback
    } finally {
      setIsSubmitting(false);
    }
  };

  const sortedAnns = [...announcements].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const audienceOf = (role: number | null) =>
    role === null ? null : role === 1 ? "Yöneticiler" : role === 2 ? "Kıdemliler" : role === 3 ? "Personel" : "Özel rol";
  const publishButton = (
    <Button type="button" leftIcon={<Plus />} onClick={() => setIsModalOpen(true)}>
      Duyuru yayınla
    </Button>
  );

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Duyurular"
        description="Ekibe duyuru gönder; herkes panelinde ve bildirimlerinde görür."
        actions={canAnnounce && sortedAnns.length > 0 ? publishButton : undefined}
      />

      <div className="space-y-4">
        {error && (
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {sortedAnns.length === 0 ? (
          <EmptyState
            bordered
            icon={<Megaphone />}
            title="Henüz duyuru yok"
            description={canAnnounce ? "İlk duyuruyu yayınlayarak ekibe ulaş." : "Yayınlanan duyurular burada görünür."}
            action={canAnnounce ? publishButton : undefined}
          />
        ) : (
          <Card className="divide-y divide-line">
            {sortedAnns.map((ann) => {
              const audience = audienceOf(ann.targetRole);
              return (
                <article key={ann.id} aria-busy={busyId === ann.id || undefined} className="relative grid aria-busy:opacity-60 gap-x-8 gap-y-3 px-5 py-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
                  <div className="flex items-center gap-2.5 self-start max-lg:pr-12">
                    <Avatar name={ann.createdByUserName} />
                    <div className="min-w-0 text-xs text-muted">
                      <p className="truncate text-[13px] font-medium text-ink">{ann.createdByUserName ?? "Bilinmeyen kullanıcı"}</p>
                      <p className="tabular-nums">{formatInstant(ann.createdAt)}{ann.updatedAt && ", düzenlendi"}</p>
                    </div>
                  </div>
                  <div className={ann.canEdit ? "min-w-0 lg:pr-12" : "min-w-0"}>
                    <h2 className="flex flex-wrap items-center gap-2 text-heading text-ink">
                      {ann.title}
                      {audience && <Badge>{audience}</Badge>}
                    </h2>
                    <p className="mt-1.5 max-w-[68ch] whitespace-pre-wrap text-sm leading-[1.375rem] text-ink-soft">{ann.body}</p>
                  </div>
                  {ann.canEdit && (
                    <div className="absolute right-3 top-4">
                      <ActionMenu
                        label={`${ann.title}: işlemler`}
                        items={[
                          { label: "Düzenle", icon: <Pencil />, onSelect: () => setEditing(ann) },
                          { label: "Sil", icon: <Trash2 />, onSelect: () => void remove(ann) },
                        ]}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </Card>
        )}
      </div>

      {editing && (
        <Modal title="Duyuruyu düzenle" description="Yeni bildirim gitmez." size="lg" onClose={() => setEditing(null)} dismissible={!busyId}>
          <form onSubmit={saveEdit}>
            <ModalBody>
              <Field label="Başlık" htmlFor="ann-edit-title">
                <Input id="ann-edit-title" required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </Field>
              <Field label="Mesaj" htmlFor="ann-edit-body">
                <Textarea id="ann-edit-body" required rows={5} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
              </Field>
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setEditing(null)} disabled={!!busyId}>Vazgeç</Button>
              <Button type="submit" loading={!!busyId}>Kaydet</Button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {isModalOpen && (
        <Modal
          title="Duyuru yayınla"
          description="Seçtiğin kitleye anında bildirim gider."
          icon={<Megaphone />}
          size="lg"
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSubmit}>
            <ModalBody>
              <Field label="Başlık" htmlFor="ann-title">
                <Input
                  id="ann-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Cumartesi vardiya değişikliği"
                />
              </Field>
              <Field label="Mesaj" htmlFor="ann-body">
                <Textarea
                  id="ann-body"
                  required
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Duyuru içeriğini yaz..."
                />
              </Field>
              <Field label="Hedef kitle" htmlFor="ann-target">
                <Select
                  id="ann-target"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value === "all" ? "all" : Number(e.target.value))}
                >
                  <option value="all">Tüm şube</option>
                  <option value={1}>Yalnız yöneticiler</option>
                  <option value={2}>Yalnız kıdemliler</option>
                  <option value={3}>Yalnız personel</option>
                </Select>
              </Field>
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                Vazgeç
              </Button>
              <Button type="submit" loading={isSubmitting}>
                Duyuru yayınla
              </Button>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </div>
  );
}
