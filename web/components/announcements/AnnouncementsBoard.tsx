"use client";

import { useState } from "react";
import type { AnnouncementDto, BranchDto } from "@/lib/types";
import { createAnnouncement } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { Megaphone, Plus } from "lucide-react";
import {
  Alert, Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, ModalBody, ModalFooter,
  PageHeader, Select, Textarea,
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
      createdAt: new Date().toISOString()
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

      if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") {
        router.refresh();
      }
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
                <article key={ann.id} className="grid gap-x-8 gap-y-3 px-5 py-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
                  <div className="flex items-center gap-2.5 self-start">
                    <Avatar name={ann.createdByUserName} />
                    <div className="min-w-0 text-xs text-muted">
                      <p className="truncate text-[13px] font-medium text-ink">{ann.createdByUserName ?? "Bilinmeyen kullanıcı"}</p>
                      <p className="tabular-nums">{formatInstant(ann.createdAt)}</p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-heading text-ink">
                      {ann.title}
                      {audience && <Badge>{audience}</Badge>}
                    </h2>
                    <p className="mt-1.5 max-w-[68ch] whitespace-pre-wrap text-sm leading-[1.375rem] text-ink-soft">{ann.body}</p>
                  </div>
                </article>
              );
            })}
          </Card>
        )}
      </div>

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
