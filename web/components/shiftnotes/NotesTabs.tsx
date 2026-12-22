"use client";

import { useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui";

export default function NotesTabs({ value }: { value: "day" | "archive" }) {
  const router = useRouter();
  return (
    <SegmentedControl
      label="Defter görünümü"
      value={value}
      onChange={(v) => router.push(v === "day" ? "/shift-notes" : "/shift-notes?view=archive")}
      options={[{ value: "day", label: "Günün defteri" }, { value: "archive", label: "Arşiv" }]}
    />
  );
}
