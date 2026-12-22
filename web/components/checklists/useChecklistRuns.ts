"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ChecklistRunDto, ChecklistRunItemDto } from "@/lib/types";
import { checkChecklistItem, startChecklistRun, uploadPhoto } from "@/lib/api-client";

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

  // İyimser işaretleme; hatada yalnız bu madde geri alınır.
  const toggle = async (runId: string, item: ChecklistRunItemDto) => {
    const mark = (isChecked: boolean) =>
      setRuns((prev) => prev.map((r) => {
        if (r.id !== runId) return r;
        const items = r.items.map((i) => (i.id === item.id ? { ...i, isChecked } : i));
        return { ...r, items, completedAt: items.every((i) => i.isChecked) ? new Date().toISOString() : null };
      }));

    mark(!item.isChecked);
    try {
      await checkChecklistItem(runId, item.id, !item.isChecked);
      router.refresh();
    } catch (err) {
      mark(item.isChecked);
      flashError(errMsg(err) || "İşaretlenemedi");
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
      router.refresh();
    } catch {
      flashError("Fotoğraf yüklenemedi.");
    } finally {
      setUploadingItemId(null);
    }
  };

  return { runs, error, setError, flashError, startingId, start, uploadingItemId, toggle, addPhoto };
}
