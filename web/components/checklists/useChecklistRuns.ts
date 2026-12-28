"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ChecklistRunDto, ChecklistRunItemDto } from "@/lib/types";
import { isOut } from "@/lib/checklist";
import { checkChecklistItem, commentChecklistItem, correctReading, deleteChecklistRun, startChecklistRun, uploadPhoto } from "@/lib/api-client";

// Bir maddede yapılan değişiklik: işaretle/geri al, değer yaz ya da nedeniyle atla.
export type ItemChange = { isChecked: boolean; value?: number; skip?: boolean; note?: string };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

// Başlatılmış listelerin durumu ve işlemleri (başlat, işaretle, fotoğraf ekle).
// Yönetim paneli ve personel ekranı ortak kullanır. Nihai kaynak DB: her işlemden
// sonra router.refresh ile sunucu verisi gelir ve buradaki durum ona eşitlenir.
export function useChecklistRuns(initialRuns: ChecklistRunDto[], branchId: string, runDate: string) {
  const router = useRouter();
  const [runs, setRuns] = useState<ChecklistRunDto[]>(initialRuns);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- bilinçli: router.refresh sonrası sunucu verisine resync
  useEffect(() => { setRuns(initialRuns); }, [initialRuns]);

  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

  const flashError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 5000);
  };

  // Sahte iyimser kayıt yok: liste maddeleriyle birlikte DB'den gelir. Hata olursa da
  // yenilenir; en sık neden bir arkadaşının aynı listeyi az önce başlatmış olmasıdır.
  const start = async (checklistId: string) => {
    if (startingId) return;
    setError(null);
    setStartingId(checklistId);
    try {
      await startChecklistRun({ branchId, checklistId, runDate });
    } catch (err) {
      flashError(errMsg(err) || "Başlatılamadı");
    } finally {
      setStartingId(null);
      router.refresh();
    }
  };

  const [removingId, setRemovingId] = useState<string | null>(null);
  const removeRun = async (runId: string) => {
    if (removingId) return;
    setError(null);
    setRemovingId(runId);
    try {
      await deleteChecklistRun(runId);
      setRuns((prev) => prev.filter((r) => r.id !== runId));
    } catch (err) {
      flashError(errMsg(err) || "Liste silinemedi");
    } finally {
      setRemovingId(null);
      router.refresh();
    }
  };

  // İyimser kayıt; hatada yalnız bu madde geri alınır.
  const save = async (runId: string, item: ChecklistRunItemDto, change: ItemChange) => {
    const put = (next: ChecklistRunItemDto) =>
      setRuns((prev) => prev.map((r) => {
        if (r.id !== runId) return r;
        const items = r.items.map((i) => (i.id === item.id ? { ...next, attachments: i.attachments } : i));
        return { ...r, items, completedAt: items.every((i) => i.isChecked || i.isSkipped) ? new Date().toISOString() : null };
      }));

    put({
      ...item,
      isChecked: change.isChecked,
      isSkipped: change.skip ?? false,
      value: change.value ?? null,
      note: change.note ?? null,
      readings: change.isChecked && change.value !== undefined
        ? [...item.readings, { value: change.value, isOut: isOut(change.value, item.min, item.max), correction: null, byName: null, at: new Date().toISOString() }]
        : item.readings,
      checkedAt: null,
      checkedByUserName: null, // kim ve saat sunucudan gelir
    });
    try {
      await checkChecklistItem(runId, item.id, change);
      router.refresh();
    } catch (err) {
      put(item);
      flashError(errMsg(err) || "İşaretlenemedi");
    }
  };

  // Not bekleyen son sınır dışı ölçüme yazılır. true = kaydedildi.
  const correct = async (runId: string, item: ChecklistRunItemDto, note: string) => {
    try {
      await correctReading(runId, item.id, note);
      router.refresh();
      return true;
    } catch (err) {
      flashError(errMsg(err) || "Not kaydedilemedi");
      return false;
    }
  };

  // Maddeye not. true = kaydedildi; yazanın adı yenilemeyle gelir.
  const comment = async (runId: string, item: ChecklistRunItemDto, text: string) => {
    try {
      await commentChecklistItem(runId, item.id, text);
      setRuns((prev) => prev.map((r) => (r.id !== runId ? r : {
        ...r, items: r.items.map((i) => (i.id === item.id ? { ...i, comment: text || null, commentByUserName: null } : i)),
      })));
      router.refresh();
      return true;
    } catch (err) {
      flashError(errMsg(err) || "Not kaydedilemedi");
      return false;
    }
  };

  // Önizleme hemen eklenir; kalıcı bağlantı yenilemeyle gelir.
  const addPhoto = async (runId: string, item: ChecklistRunItemDto, file: File) => {
    setUploadingItemId(item.id);
    try {
      const downloadUrl = await uploadPhoto(file, "checklist", item.id);
      setRuns((prev) => prev.map((r) => (r.id !== runId ? r : {
        ...r,
        items: r.items.map((i) => (i.id === item.id
          ? { ...i, attachments: [...i.attachments, { id: `temp-${Date.now()}`, fileName: file.name, contentType: file.type, downloadUrl }] }
          : i)),
      })));
      // Fotoğrafla kapanan maddede fotoğraf zaten kanıttır; ayrıca işaretletme.
      if (item.kind === 2 && !item.isChecked) await save(runId, item, { isChecked: true });
      else router.refresh();
    } catch {
      flashError("Fotoğraf yüklenemedi.");
    } finally {
      setUploadingItemId(null);
    }
  };

  return { runs, error, setError, flashError, startingId, start, removingId, removeRun, uploadingItemId, save, correct, comment, addPhoto };
}
