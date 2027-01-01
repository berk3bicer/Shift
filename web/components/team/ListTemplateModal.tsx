"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { ApiClientError, fetchListTemplate, saveListTemplate } from "@/lib/api-client";
import { StaffListKind, type ListTemplateDto } from "@/lib/types";
import { Alert, Button, IconButton, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Spinner } from "@/components/ui";

type Row = ListTemplateDto["items"][number] & { key: string };
type Draft = { rows: Row[]; suggested: boolean; changed: boolean };

let lastKey = 0; // yeni satırın kimliği yok; React için sıra numarası
const newKey = () => `yeni-${++lastKey}`;

// Yeni açılan listelere kopyalanacak işler. Açık listeler bundan etkilenmez.
export default function ListTemplateModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<number>(StaffListKind.Entry);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = drafts[kind];

  useEffect(() => {
    if (drafts[kind]) return;
    let live = true;
    fetchListTemplate(kind)
      .then((t) => live && setDrafts((d) => ({
        ...d,
        [kind]: { rows: t.items.map((i) => ({ ...i, key: i.id ?? newKey() })), suggested: t.isSuggested, changed: false },
      })))
      .catch((e) => live && setError(e instanceof ApiClientError ? e.message : "Liste okunamadı."));
    return () => { live = false; };
  }, [kind, drafts]);

  const change = (rows: Row[]) => setDrafts((d) => ({ ...d, [kind]: { ...d[kind], rows, changed: true } }));
  const move = (i: number, by: number) => {
    const rows = [...draft.rows];
    [rows[i], rows[i + by]] = [rows[i + by], rows[i]];
    change(rows);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      for (const [k, d] of Object.entries(drafts))
        if (d.changed) await saveListTemplate(Number(k), d.rows.map(({ id, title, note }) => ({ id, title: title.trim(), note })));
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Liste kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Alıştırma ve ayrılış listesi" description="Yeni açılan listeler bunlarla başlar." size="lg" onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <SegmentedControl<number>
            label="Liste"
            value={kind}
            onChange={setKind}
            options={[{ value: StaffListKind.Entry, label: "İşe alıştırma" }, { value: StaffListKind.Exit, label: "Ayrılış" }]}
          />
          {!draft ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : (
            <>
              {draft.suggested && !draft.changed && <p className="text-[13px] text-muted">Önerilen liste. Değiştirip kaydedince senin listen olur.</p>}
              {draft.rows.length === 0 && <p className="text-sm text-muted">Listede iş yok. Yeni açılan listelerde yalnız sistemin izlediği satırlar görünür.</p>}
              <ul className="space-y-2">
                {draft.rows.map((r, i) => (
                  <li key={r.key} className="flex flex-wrap items-center gap-1">
                    <div className="min-w-40 flex-1">
                      <Input
                        aria-label={`${i + 1}. iş`}
                        required
                        minLength={2}
                        maxLength={100}
                        value={r.title}
                        onChange={(e) => change(draft.rows.map((x) => (x.key === r.key ? { ...x, title: e.target.value } : x)))}
                      />
                    </div>
                    <span className="ml-auto flex">
                      <IconButton type="button" label={`${r.title || "Satır"}: yukarı`} className="size-11!" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></IconButton>
                      <IconButton type="button" label={`${r.title || "Satır"}: aşağı`} className="size-11!" disabled={i === draft.rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></IconButton>
                      <IconButton type="button" label={`${r.title || "Satır"}: sil`} className="size-11!" onClick={() => change(draft.rows.filter((x) => x.key !== r.key))}><Trash2 /></IconButton>
                    </span>
                  </li>
                ))}
              </ul>
              <Button type="button" variant="secondary" className="h-11!" leftIcon={<Plus />}
                onClick={() => change([...draft.rows, { id: null, title: "", note: null, key: newKey() }])}>
                İş ekle
              </Button>
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={!Object.values(drafts).some((d) => d.changed)}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
