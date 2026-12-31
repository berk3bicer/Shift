"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import { ApiClientError, deleteTrainingPhoto, saveTrainingCard, uploadPhoto } from "@/lib/api-client";
import { MAX_PHOTOS, MAX_STEPS, PLAN_DAYS } from "@/lib/training";
import { positionIdFor } from "@/lib/sector-pack";
import type { BranchDto, PositionDto, SectorPackDto, TrainingCardDto } from "@/lib/types";
import { Alert, Button, Checkbox, Field, IconButton, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";
import { usePilot } from "@/components/shell/PilotContext";

let seq = 0;
const row = (text = "") => ({ key: ++seq, text });
type NewPhoto = { key: number; file: File; url: string };

export default function CardForm({
  editing,
  branch,
  branches,
  positions,
  allBranches,
  presets,
  onClose,
  onSaved,
}: {
  editing: TrainingCardDto | null;
  branch: BranchDto;
  branches: BranchDto[];
  positions: PositionDto[];
  allBranches: boolean;
  presets: SectorPackDto["cards"]; // alanın hazır kartları; okunamadıysa boş
  onClose: () => void;
  onSaved: () => void;
}) {
  const pilot = usePilot();
  const [savedId, setSavedId] = useState(editing?.id ?? null); // kart kaydolup fotoğraf yüklenemezse ikinci deneme aynı kartı günceller
  const [title, setTitle] = useState(editing?.title ?? "");
  const [steps, setSteps] = useState(() => (editing ? editing.steps.map(row) : [row(), row(), row()]));
  const [videoUrl, setVideoUrl] = useState(editing?.videoUrl ?? "");
  const [positionId, setPositionId] = useState(editing?.positionId ?? "");
  const [branchId, setBranchId] = useState(editing ? (editing.branchId ?? "") : allBranches ? "" : branch.id);
  const [day, setDay] = useState(editing?.day ? String(editing.day) : "");
  const [needed, setNeeded] = useState(editing?.neededOnShift ?? false);
  const [photos, setPhotos] = useState(editing?.photos ?? []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Önizleme adresleri pencere kapanınca bırakılır.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const untouched = !editing && !title.trim() && steps.every((s) => !s.text.trim());
  const room = MAX_PHOTOS - photos.length - added.length;

  function onFiles(files: FileList | null) {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/")).slice(0, room);
    const next = images.map((file) => ({ key: ++seq, file, url: URL.createObjectURL(file) }));
    urls.current.push(...next.map((n) => n.url));
    setAdded((cur) => [...cur, ...next]);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const lines = steps.map((s) => s.text.trim()).filter(Boolean);
    if (lines.length === 0) return setError("En az bir adım yaz.");
    setSaving(true);
    setError(null);
    try {
      const id = await saveTrainingCard({
        id: savedId, title: title.trim(), steps: lines, videoUrl: videoUrl.trim() || null,
        positionId: positionId || null, branchId: branchId || null, day: day ? Number(day) : null, neededOnShift: needed,
      });
      setSavedId(id);
      for (const photo of removed) {
        await deleteTrainingPhoto(photo);
        setRemoved((cur) => cur.filter((x) => x !== photo));
      }
      for (const photo of added) {
        URL.revokeObjectURL(await uploadPhoto(photo.file, "training", id));
        setAdded((cur) => cur.filter((x) => x.key !== photo.key));
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kart kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Kartı düzenle" : "Yeni eğitim kartı"} size="xl" onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          {untouched && presets.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink-soft">Örnekten başla, kendi işletmene göre düzelt</p>
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <Button
                    key={p.title}
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setTitle(p.title);
                      setSteps(p.steps.map(row));
                      setDay(p.day ? String(p.day) : "");
                      setNeeded(p.neededOnShift);
                      setPositionId(positionIdFor(positions, p.position));
                    }}
                  >
                    {p.title}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <Field label="İşin adı" htmlFor="card-title">
            <Input id="card-title" required minLength={2} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Adımlar</legend>
            {steps.map((s, i) => (
              <div key={s.key} className="flex items-start gap-2">
                <span className="w-5 pt-2.5 text-right text-xs tabular-nums text-faint">{i + 1}</span>
                <Textarea
                  aria-label={`Adım ${i + 1}`}
                  rows={1}
                  maxLength={200}
                  className="min-h-9! flex-1 resize-none! field-sizing-content"
                  value={s.text}
                  onChange={(e) => setSteps((cur) => cur.map((x) => (x.key === s.key ? { ...x, text: e.target.value } : x)))}
                />
                <IconButton type="button" label={`Adım ${i + 1}: sil`} disabled={steps.length === 1} onClick={() => setSteps((cur) => cur.filter((x) => x.key !== s.key))}>
                  <X />
                </IconButton>
              </div>
            ))}
            {steps.length < MAX_STEPS && (
              <Button type="button" variant="ghost" size="sm" leftIcon={<Plus />} onClick={() => setSteps((cur) => [...cur, row()])}>
                Adım ekle
              </Button>
            )}
          </fieldset>

          <div>
            <p className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-ink-soft">
              Fotoğraf <span className="text-xs font-normal text-faint">İsteğe bağlı, en çok {MAX_PHOTOS}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                ...photos.map((p) => ({ key: p.id, url: p.url, drop: () => { setPhotos((c) => c.filter((x) => x.id !== p.id)); setRemoved((c) => [...c, p.id]); } })),
                ...added.map((p) => ({ key: String(p.key), url: p.url, drop: () => setAdded((c) => c.filter((x) => x.key !== p.key)) })),
              ].map((p, i) => (
                <div key={p.key} className="relative size-24 overflow-hidden rounded-lg border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`${i + 1}. fotoğraf`} className="size-full object-cover" />
                  <IconButton type="button" size="sm" variant="secondary" label={`${i + 1}. fotoğrafı sil`} className="absolute right-1 top-1" disabled={saving} onClick={p.drop}>
                    <X />
                  </IconButton>
                </div>
              ))}
              {room > 0 && !pilot && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                  className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-xs text-muted transition-colors hover:bg-subtle"
                >
                  <ImagePlus aria-hidden="true" className="size-5" />
                  Ekle
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
          </div>

          <Field label="Video bağlantısı" htmlFor="card-video" optional hint="Telefonla çekip YouTube'a liste dışı yükleyebilirsin.">
            <Input id="card-video" type="url" maxLength={500} placeholder="https://" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
          </Field>

          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <Field label="Kim öğrenecek" htmlFor="card-position">
              <Select id="card-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
                <option value="">Bütün ekip</option>
                {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Yeni gelen ne zaman öğrensin" htmlFor="card-day">
              <Select id="card-day" value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="">Sırası yok</option>
                {Array.from({ length: PLAN_DAYS }, (_, i) => <option key={i} value={i + 1}>{i + 1}. gün</option>)}
              </Select>
            </Field>
            {branches.length > 1 && (
              <Field label="Şube" htmlFor="card-branch">
                <Select id="card-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  {allBranches && <option value="">Bütün şubeler</option>}
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
            )}
          </div>

          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
            <Checkbox checked={needed} onChange={(e) => setNeeded(e.target.checked)} />
            <span>
              Vardiyada hep bilen biri olsun
              <span className="block text-xs text-muted">Bilen kimse yoksa çizelgede yazar. Yayınlamayı durdurmaz.</span>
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
