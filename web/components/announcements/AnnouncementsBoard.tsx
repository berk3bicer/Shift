"use client";

import { useEffect, useState } from "react";
import type { AnnouncementAudienceDto, AnnouncementDto, AnnouncementTarget, BranchDto } from "@/lib/types";
import { createAnnouncement, deleteAnnouncement, fetchAnnouncementAudience, updateAnnouncement } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import {
  ActionMenu, Alert, Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, ModalBody, ModalFooter,
  PageHeader, Select, Textarea, useConfirm,
} from "@/components/ui";
import { formatDayLong, formatInstant } from "@/lib/date";
import MarkAnnouncementsRead from "./MarkAnnouncementsRead";
import ReadersModal from "./ReadersModal";

import { useDropQuery } from "@/lib/useDropQuery";

// Seçim kutusunun değerleri → kime gideceği.
const TARGETS: { value: string; label: string; target: AnnouncementTarget }[] = [
  { value: "all", label: "Tüm şube", target: { targetRole: null, workday: null } },
  { value: "today", label: "Bugün çalışanlar", target: { targetRole: null, workday: 0 } },
  { value: "tomorrow", label: "Yarın çalışanlar", target: { targetRole: null, workday: 1 } },
  { value: "managers", label: "Yalnız yöneticiler", target: { targetRole: 1, workday: null } },
  { value: "seniors", label: "Yalnız kıdemliler", target: { targetRole: 2, workday: null } },
  { value: "staff", label: "Yalnız personel", target: { targetRole: 3, workday: null } },
];

const shortList = (names: string[]) => names.slice(0, 6).join(", ") + (names.length > 6 ? ` ve ${names.length - 6} kişi daha` : "");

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
  const [targetKey, setTargetKey] = useState("all");
  const target = TARGETS.find((t) => t.value === targetKey)!.target;
  const [audience, setAudience] = useState<{ key: string; data: AnnouncementAudienceDto } | null>(null);
  const [readersOf, setReadersOf] = useState<AnnouncementDto | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pencere açıkken seçime göre kime gideceği; alınamazsa satır çıkmaz, yayınlamayı durdurmaz.
  useEffect(() => {
    if (!isModalOpen) return;
    let live = true;
    fetchAnnouncementAudience(branch.id, TARGETS.find((t) => t.value === targetKey)!.target).then(
      (data) => { if (live) setAudience({ key: targetKey, data }); },
      () => { if (live) setAudience(null); },
    );
    return () => { live = false; };
  }, [isModalOpen, branch.id, targetKey]);
  const reach = audience?.key === targetKey ? audience.data : null;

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

    const tempId = "mock-ann-" + Date.now();
    const newAnn: AnnouncementDto = {
      id: tempId,
      title: title.trim(),
      body: content.trim(),
      branchId: branch.id,
      targetRole: target.targetRole,
      createdByUserId: currentUserId,
      createdByUserName: "Sen",
      createdAt: new Date().toISOString(),
      updatedAt: null,
      canEdit: false, // sunucudaki kayıt gelene kadar
      workDay: null,
      recipientCount: 0,
      readCount: 0,
      unread: false,
    };

    // Optimistic Update
    setAnnouncements(prev => [newAnn, ...prev]);
    setIsModalOpen(false);

    try {
      await createAnnouncement({
        branchId: branch.id,
        title: newAnn.title,
        body: newAnn.body,
        ...target,
      });
      setTitle("");
      setContent("");
      setTargetKey("all");

      router.refresh();
    } catch (err) {
      setError(errMsg(err) || "Duyuru paylaşılamadı");
      setAnnouncements(prev => prev.filter(a => a.id !== tempId)); // Rollback
    } finally {
      setIsSubmitting(false);
    }
  };

  const sortedAnns = [...announcements].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const audienceOf = ({ targetRole: role, workDay }: AnnouncementDto) =>
    workDay ? `${formatDayLong(workDay)} çalışanları` : role === null ? null : role === 1 ? "Yöneticiler" : role === 2 ? "Kıdemliler" : role === 3 ? "Personel" : "Özel rol";
  const publishButton = (
    <Button type="button" leftIcon={<Plus />} onClick={() => setIsModalOpen(true)}>
      Duyuru yayınla
    </Button>
  );

  return (
    <div>
      {confirmDialog}
      <MarkAnnouncementsRead ids={initialAnnouncements.filter((a) => a.unread).map((a) => a.id)} />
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
              const audience = audienceOf(ann);
              return (
                <article key={ann.id} aria-busy={busyId === ann.id || undefined} className="relative flex gap-3 px-5 py-5 aria-busy:opacity-60">
                  <Avatar name={ann.createdByUserName} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className={ann.canEdit ? "pr-10" : undefined}>
                      <h2 className="flex flex-wrap items-center gap-2 text-heading text-ink wrap-anywhere">
                        {ann.title}
                        {audience && <Badge>{audience}</Badge>}
                      </h2>
                      <p className="text-[13px] tabular-nums text-muted">
                        {ann.createdByUserName ?? "Bilinmeyen kullanıcı"}, {formatInstant(ann.createdAt)}{ann.updatedAt && ", düzenlendi"}
                      </p>
                    </div>
                    <p className="mt-2 max-w-[68ch] whitespace-pre-wrap text-sm leading-[1.375rem] text-ink-soft wrap-anywhere">{ann.body}</p>
                    {ann.recipientCount > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button
                          type="button"
                          onClick={() => setReadersOf(ann)}
                          className="text-[13px] font-medium tabular-nums text-muted underline underline-offset-2 hover:text-ink max-sm:min-h-11"
                        >
                          {ann.readCount === ann.recipientCount ? "Herkes okudu" : ann.readCount === 0 ? "Henüz kimse okumadı" : `${ann.recipientCount} kişiden ${ann.readCount} kişi okudu`}
                        </button>
                        <span aria-hidden="true" className="h-1.5 w-32 overflow-hidden rounded-full bg-ink/10">
                          <span className="block size-full origin-left bg-success" style={{ transform: `scaleX(${ann.readCount / ann.recipientCount})` }} />
                        </span>
                      </div>
                    )}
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

      {readersOf && <ReadersModal announcement={readersOf} onClose={() => setReadersOf(null)} />}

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
                  value={targetKey}
                  onChange={(e) => setTargetKey(e.target.value)}
                >
                  {TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
              </Field>
              <div className="min-h-10 text-[13px] leading-5" aria-live="polite">
                {reach && (
                  <p className="text-muted wrap-anywhere">
                    {reach.names.length === 0
                      ? target.workday !== null ? "O gün çalışan başka kimse yok." : "Bu seçimde başka kimse yok."
                      : `${reach.names.length} kişiye gidecek: ${shortList(reach.names)}`}
                  </p>
                )}
                {reach && reach.unreached.length > 0 && (
                  <p className="mt-1 text-warning-ink wrap-anywhere">Hesabı yok, sen haber ver: {shortList(reach.unreached)}</p>
                )}
              </div>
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
