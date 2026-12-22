"use client";

import { useState } from "react";
import { LayoutTemplate, Pencil, Trash2 } from "lucide-react";
import type { ScheduleTemplateDto } from "@/lib/types";
import { fetchTemplates, saveTemplate, renameTemplate, deleteTemplate, ApiClientError } from "@/lib/api-client";
import { formatHours } from "@/lib/format";
import { Alert, Button, Field, IconButton, Input, Modal, ModalBody, Select, useConfirm } from "@/components/ui";
import { useRouter } from "next/navigation";

function summary(t: ScheduleTemplateDto): string {
  return [
    `${t.shiftCount} vardiya`,
    t.personCount > 0 && `${t.personCount} kişi`,
    t.openCount > 0 && `${t.openCount} açık`,
    formatHours(t.hours),
  ].filter(Boolean).join(" · ");
}

// Kayıtlı haftalar: seçili haftaya uygula, bu haftayı kaydet, adını değiştir, sil.
export default function TemplatesModal({
  templates: initial,
  branchId,
  weekStartIso,
  weekLabel,
  shiftCount,
  onApply,
  onClose,
}: {
  templates: ScheduleTemplateDto[];
  branchId: string;
  weekStartIso: string;
  weekLabel: string;
  shiftCount: number;
  onApply: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [templates, setTemplates] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null); // süren işlem: şablon id'si ya da "save"
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [target, setTarget] = useState(""); // "" = yeni şablon
  const [name, setName] = useState("");
  const [nameMissing, setNameMissing] = useState(false);

  async function run(key: string, work: () => Promise<string | null>) {
    setBusy(key);
    setMessage(null);
    try {
      const done = await work();
      if (done === null) return; // uygulandı, modal kapandı
      setTemplates(await fetchTemplates(branchId));
      setMessage({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiClientError ? e.message : "İşlem yapılamadı. Tekrar dene." });
    } finally {
      setBusy(null);
    }
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    const overwrite = templates.find((t) => t.id === target);
    const finalName = overwrite?.name ?? name.trim();
    if (!finalName) {
      setNameMissing(true);
      return;
    }
    void run("save", async () => {
      await saveTemplate(branchId, weekStartIso, finalName, overwrite?.id);
      setName("");
      setNameMissing(false);
      setTarget("");
      return overwrite ? `${finalName} bu haftayla güncellendi.` : `${finalName} kaydedildi.`;
    });
  }

  function onRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    void run(renaming.id, async () => {
      await renameTemplate(renaming.id, renaming.name);
      setRenaming(null);
      return "Şablonun adı değişti.";
    });
  }

  async function onDelete(t: ScheduleTemplateDto) {
    const ok = await confirm({
      title: `${t.name} silinsin mi?`,
      description: "Şablon kalıcı olarak silinir. Çizelgedeki vardiyalar yerinde kalır.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    void run(t.id, async () => {
      await deleteTemplate(t.id);
      if (target === t.id) setTarget("");
      return `${t.name} silindi.`;
    });
  }

  return (
    <>
      <Modal
        size="lg"
        icon={<LayoutTemplate />}
        title="Hafta şablonları"
        description="Düzenini kaydet, istediğin haftaya taslak olarak aç."
        onClose={onClose}
        dismissible={!busy}
      >
        <ModalBody>
          {message && (
            <Alert tone={message.ok ? "success" : "danger"} onDismiss={() => setMessage(null)}>
              {message.text}
            </Alert>
          )}

          {templates.length > 0 ? (
            <section className="space-y-2">
              <ul className="divide-y divide-line rounded-lg border border-line">
                {templates.map((t) => (
                  <li key={t.id} className="px-3.5 py-3">
                    {renaming?.id === t.id ? (
                      <form onSubmit={onRename} className="flex flex-wrap items-center gap-2">
                        <Input
                          autoFocus
                          aria-label="Şablon adı"
                          value={renaming.name}
                          maxLength={60}
                          onChange={(e) => setRenaming({ id: t.id, name: e.target.value })}
                          className="min-w-40 flex-1"
                        />
                        <Button type="submit" size="sm" loading={busy === t.id}>Kaydet</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)}>Vazgeç</Button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{t.name}</p>
                          <p className="mt-0.5 text-xs tabular-nums text-muted">{summary(t)}</p>
                        </div>
                        <IconButton type="button" label={`${t.name}: adını değiştir`} disabled={!!busy} onClick={() => setRenaming({ id: t.id, name: t.name })}>
                          <Pencil />
                        </IconButton>
                        <IconButton type="button" label={`${t.name}: sil`} disabled={!!busy} onClick={() => onDelete(t)}>
                          <Trash2 />
                        </IconButton>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          aria-label={`${t.name}: uygula`}
                          loading={busy === t.id}
                          disabled={!!busy}
                          onClick={() => void run(t.id, async () => { await onApply(t.id); return null; })}
                        >
                          Uygula
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-xs leading-5 text-muted">
                {weekLabel} haftasına taslak olarak eklenir, ekip sen yayınlayana kadar görmez.
                {shiftCount > 0 && " Zaten var olan vardiyalar ikinci kez eklenmez."} İzinli ya da ayrılmış kişinin
                vardiyası açık bırakılır.
              </p>
            </section>
          ) : (
            <p className="rounded-lg border border-line bg-subtle px-3.5 py-3 text-[13px] leading-5 text-muted">
              Henüz şablon yok. Normal bir haftanı kaydet, sonraki haftalarda tek dokunuşla doldur. Bayram ya da yaz düzeni
              için ayrı şablon tutabilirsin.
            </p>
          )}

          <section className="border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-ink">Bu haftayı kaydet</h3>
            {shiftCount === 0 ? (
              <p className="mt-1 text-[13px] text-muted">{weekLabel} haftası boş. Kaydetmek için önce vardiya ekle.</p>
            ) : (
              <form onSubmit={onSave} noValidate className="mt-3 space-y-3">
                {templates.length > 0 && (
                  <Field label="Nereye" htmlFor="template-target">
                    <Select id="template-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                      <option value="">Yeni şablon</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>{t.name} (üzerine yaz)</option>
                      ))}
                    </Select>
                  </Field>
                )}
                {target === "" && (
                  <Field
                    label="Şablon adı"
                    htmlFor="template-name"
                    error={nameMissing && !name.trim() ? "Şablona bir ad ver." : undefined}
                    hint="Örnek: Kış haftası"
                  >
                    <Input
                      id="template-name"
                      value={name}
                      maxLength={60}
                      aria-invalid={nameMissing && !name.trim() ? true : undefined}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>
                )}
                <Button type="submit" variant="secondary" loading={busy === "save"} disabled={!!busy}>
                  {target === "" ? `${shiftCount} vardiyayı kaydet` : "Üzerine yaz"}
                </Button>
              </form>
            )}
          </section>
        </ModalBody>
      </Modal>
      {confirmDialog}
    </>
  );
}
