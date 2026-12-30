"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { readAnnouncements } from "@/lib/api-client";

// Duyurular sayfası açılınca ekrandakiler okunmuş sayılır; zildeki bildirimleri de düşer.
export default function MarkAnnouncementsRead({ ids }: { ids: string[] }) {
  const router = useRouter();
  const key = ids.join();
  useEffect(() => {
    if (!key) return;
    readAnnouncements(key.split(",")).then(() => router.refresh(), () => {}); // olmazsa sayfa yeniden açılınca denenir
  }, [key, router]);
  return null;
}
