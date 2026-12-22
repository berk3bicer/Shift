"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteShiftNote, readShiftNotes, resolveShiftNote } from "@/lib/api-client";

// Not üzerindeki işlemler: okudum, halloldu, sil. Liste sunucudan yenilenene kadar düğme bekler.
export function useNoteActions(branchId: string) {
  const router = useRouter();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(id: string, work: () => Promise<void>) {
    setTarget(id);
    setError(null);
    start(async () => {
      try {
        await work();
        start(() => router.refresh());
      } catch (err) {
        setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");
      }
    });
  }

  return {
    busyId: pending ? target : null,
    error,
    setError,
    refresh: () => start(() => router.refresh()),
    read: (ids: string[]) => run("read", () => readShiftNotes(branchId, ids)),
    resolve: (id: string, resolved: boolean) => run(id, () => resolveShiftNote(id, resolved)),
    remove: (id: string) => run(id, () => deleteShiftNote(id)),
  };
}
