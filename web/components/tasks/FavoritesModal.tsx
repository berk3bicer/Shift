"use client";

import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  Alert, Button, Checkbox, Field, IconButton, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select, Textarea, useConfirm,
} from "@/components/ui";
import { createTasksFromFavorites, deleteFavorite, updateFavorite, type FavoriteInput } from "@/lib/api-client";
import { todayIso } from "@/lib/date";
import { dueFor, type DueChoice } from "@/lib/favorites";
import { TASK_PRIORITY, metaOr } from "@/lib/status";
import { CATEGORY_LABEL } from "@/lib/taskMeta";
import type { FavoriteTaskDto, PositionDto, StaffDto } from "@/lib/types";
import { usePilot } from "@/components/shell/PilotContext";

// Favori görevler: seç, gününü söyle, hepsi birden görev olur. Satırdan düzenlenir ve silinir.
export default function FavoritesModal({
  favorites,
  branchId,
  positions,
  staff,
  onClose,
  onChanged,
}: {
  favorites: FavoriteTaskDto[];
  branchId: string;
  positions: PositionDto[];
  staff: StaffDto[];
  onClose: () => void;
  onChanged: () => void; // sunucudan tazele
}) {
  const pilot = usePilot();
  const { confirm, confirmDialog } = useConfirm();
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState<DueChoice>("today");
  const [person, setPerson] = useState("");
  const [editing, setEditing] = useState<(FavoriteInput & { id: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const chosen = favorites.filter((f) => picked.includes(f.id)).map((f) => f.id);

  async function run(action: () => Promise<unknown>, done: () => void) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await action();
      done();
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem yapılamadı.");
    } finally {
      busy.current = false;
      setSaving(false);
      onChanged();
    }
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (chosen.length === 0) return;
    void run(
      () => createTasksFromFavorites({ branchId, favoriteIds: chosen, dueDate: dueFor(due, todayIso()), assignedUserId: person || null }),
      onClose,
    );
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title.trim()) return;
    const { id, ...fields } = editing;
    void run(() => updateFavorite(id, { ...fields, title: fields.title.trim(), description: fields.description?.trim() || null }), () => setEditing(null));
  };

  async function remove(f: FavoriteTaskDto) {
    const ok = await confirm({ title: "Favorilerden çıkarılsın mı?", description: `"${f.title}" favori listesinden silinir, verilmiş görevler durur.`, confirmLabel: "Favoriyi sil", tone: "danger" });
    if (ok) await run(() => deleteFavorite(f.id), () => setPicked((p) => p.filter((id) => id !== f.id)));
  }

  return (
    <>
      <Modal title={editing ? "Favoriyi düzenle" : "Favoriler"} size="lg" onClose={onClose} dismissible={!saving}>
        {editing ? (
          <form key="edit" onSubmit={save}>
            <ModalBody>
              {error && <Alert tone="danger">{error}</Alert>}
              <Field label="Başlık" htmlFor="fav-title">
                <Input id="fav-title" required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </Field>
              <Field label="Açıklama" htmlFor="fav-desc" optional>
                <Textarea id="fav-desc" rows={3} value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Öncelik" htmlFor="fav-priority">
                  <Select id="fav-priority" value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) })}>
                    {[0, 1, 2, 3].map((p) => <option key={p} value={p}>{metaOr(TASK_PRIORITY, p).label}</option>)}
                  </Select>
                </Field>
                <Field label="Kategori" htmlFor="fav-category">
                  <Select id="fav-category" value={editing.category} onChange={(e) => setEditing({ ...editing, category: Number(e.target.value) })}>
                    {CATEGORY_LABEL.map((label, i) => <option key={label} value={i}>{label}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Pozisyon" htmlFor="fav-position" optional>
                <Select id="fav-position" value={editing.assignedPositionId ?? ""} onChange={(e) => setEditing({ ...editing, assignedPositionId: e.target.value || null })}>
                  <option value="">Yok</option>
                  {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              {!pilot && <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
                <Checkbox checked={editing.requiresPhoto} onChange={(e) => setEditing({ ...editing, requiresPhoto: e.target.checked })} />
                Fotoğraf iste
              </label>}
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => { setEditing(null); setError(null); }} disabled={saving}>Vazgeç</Button>
              <Button type="submit" loading={saving}>Kaydet</Button>
            </ModalFooter>
          </form>
        ) : (
          <form key="list" onSubmit={add}>
            <ModalBody>
              {error && <Alert tone="danger">{error}</Alert>}
              {favorites.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted">Sık verdiğin işleri görevdeki yıldızla buraya ekle, sonra tek seferde yeniden ver.</p>
              ) : (
                <>
                  <ul className="divide-y divide-line">
                    {favorites.map((f) => (
                      <li key={f.id} className="flex items-center gap-1">
                        <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                          <Checkbox
                            checked={picked.includes(f.id)}
                            onChange={(e) => setPicked((p) => (e.target.checked ? [...p, f.id] : p.filter((id) => id !== f.id)))}
                          />
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-medium text-ink">{f.title}</span>
                            <span className="block text-xs text-muted">
                              {[CATEGORY_LABEL[f.category], f.assignedPositionName, !pilot && f.requiresPhoto && "Fotoğraf isteniyor"].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </label>
                        <IconButton
                          type="button"
                          size="sm"
                          label={`${f.title}: düzenle`}
                          onClick={() => {
                            setError(null);
                            setEditing({ id: f.id, title: f.title, description: f.description, priority: f.priority, category: f.category, requiresPhoto: f.requiresPhoto, assignedPositionId: f.assignedPositionId });
                          }}
                        >
                          <Pencil />
                        </IconButton>
                        <IconButton type="button" size="sm" label={`${f.title}: favorilerden sil`} onClick={() => void remove(f)}>
                          <Trash2 />
                        </IconButton>
                      </li>
                    ))}
                  </ul>
                  <SegmentedControl<DueChoice>
                    label="Son gün"
                    className="w-full"
                    value={due}
                    onChange={setDue}
                    options={[{ value: "today", label: "Bugün" }, { value: "tomorrow", label: "Yarın" }, { value: "none", label: "Tarihsiz" }]}
                  />
                  <Field label="Kişi" htmlFor="fav-person" optional hint="Seçmezsen favorideki pozisyona verilir.">
                    <Select id="fav-person" value={person} onChange={(e) => setPerson(e.target.value)}>
                      <option value="">Kişi seçme</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
                    </Select>
                  </Field>
                </>
              )}
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
              {favorites.length > 0 && (
                <Button type="submit" loading={saving} disabled={chosen.length === 0}>
                  {chosen.length === 0 ? "Görev seç" : `${chosen.length} görevi ekle`}
                </Button>
              )}
            </ModalFooter>
          </form>
        )}
      </Modal>
      {confirmDialog}
    </>
  );
}
