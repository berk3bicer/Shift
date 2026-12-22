import type { Metadata } from "next";
import { TrialBoard } from "@/components/admin/TrialBoard";

export const metadata: Metadata = { title: "Denemeler | Shiftle yönetim" };

export default function Page() {
  return <TrialBoard />;
}
