"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, cancelBreakRequest, clockIn, clockOut, endBreak, scanClock, startBreak } from "@/lib/api-client";
import type { ClockQrCode } from "@/lib/clock-qr";
import { isUnreachable } from "@/lib/offline-clock";
import { scanNotice, type ClockAction } from "@/lib/clock-state";
import type { BreakTypeDto } from "@/lib/types";

export type ClockChoice = "break" | "out";

const FAILED: Record<ClockAction, string> = {
  in: "Giriş yapılamadı.", out: "Çıkış yapılamadı.", breakStart: "Molaya çıkılamadı.", breakEnd: "Moladan dönüş kaydedilemedi.", cancel: "İstek geri alınamadı.",
};

// Personelin ekranı ile yöneticinin kendi düğmeleri aynı yoldan geçer. Çift basma kapalıdır;
// düğmeler yeni durum ekrana gelene kadar açılmaz.
export function useClockActions(branchId: string | null, types: BreakTypeDto[]) {
  const router = useRouter();
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [last, setLast] = useState<ClockAction | "scan" | ClockChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [choice, setChoice] = useState<{ branchId: string; ticket: string } | null>(null);
  const [picking, setPicking] = useState(false); // birden çok mola türü: hangisi?
  const [pickedType, setPickedType] = useState<string | null>(null);
  const [lost, setLost] = useState(false); // son istek sunucuya ulaşamadı
  const busy = saving || refreshing;

  // Sunucuya ulaşılamadıysa false.
  async function run(key: ClockAction | "scan" | ClockChoice, work: () => Promise<void>, fallback: string): Promise<boolean> {
    if (lock.current) return true;
    lock.current = true;
    setSaving(true);
    setLast(key);
    setError(null);
    setNotice(null);
    try {
      await work();
      setLost(false);
      startRefresh(() => router.refresh());
      return true;
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : fallback);
      // Sunucu reddettiyse ekrandaki durum eskimiş olabilir. Hata yerinde kalır.
      if (err instanceof ApiClientError && [400, 403, 404].includes(err.status)) startRefresh(() => router.refresh());
      setLost(isUnreachable(err));
      return !isUnreachable(err);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  function press(action: ClockAction) {
    if (action === "in" && !branchId) return setError("Şube bilgin bulunamadı. Yöneticinle görüş.");
    if (action === "breakStart" && types.length > 1) {
      setError(null);
      setNotice(null);
      return setPicking(true);
    }
    void run(action, () => {
      switch (action) {
        case "in": return clockIn(branchId!, 2);
        case "out": return clockOut();
        case "breakStart": return startBreak(2, null, types[0]?.id);
        case "breakEnd": return endBreak(2);
        case "cancel": return cancelBreakRequest();
      }
    }, FAILED[action]);
  }

  function pickType(id: string) {
    setPickedType(id);
    void run("breakStart", async () => {
      await startBreak(2, null, id);
      setPicking(false);
    }, FAILED.breakStart);
  }

  const scan = (code: ClockQrCode) =>
    run("scan", async () => {
      const r = await scanClock(code.branchId, { token: code.token });
      if (r.action === "choose") setChoice({ branchId: code.branchId, ticket: r.ticket! });
      else setNotice({ tone: "success", text: scanNotice(r) });
    }, "QR okutulamadı.");

  const choose = (action: ClockChoice, breakTypeId?: string) => {
    setPickedType(breakTypeId ?? null);
    return run(action, async () => {
      if (!choice) return;
      const r = await scanClock(choice.branchId, { ticket: choice.ticket, action, breakTypeId });
      setChoice(null);
      setNotice({ tone: "success", text: scanNotice(r) });
    }, "Kaydedilemedi.");
  };

  function closeTypes() {
    setPicking(false);
    setError(null);
  }

  // Süresi dolan seçim: kişi kodu yeniden okutmaya geçiyor.
  function discardChoice() {
    setChoice(null);
    setError(null);
  }

  function dropChoice() {
    setChoice(null);
    setError(null);
    setNotice({ tone: "warning", text: "Henüz kaydedilmedi. Molaya ya da çıkışa karar verince kodu yeniden okut." });
  }

  return {
    busy, loading: busy ? last : null, error, notice, choice,
    press, scan, choose, dropChoice, discardChoice,
    types, picking, pickedType, pickType, closeTypes,
    lost, retry: () => { setLost(false); setError(null); startRefresh(() => router.refresh()); },
    clearError: () => setError(null),
    clearNotice: () => setNotice(null),
  };
}
