import type { Metadata } from "next";
import { CodeList } from "@/components/admin/CodeList";

export const metadata: Metadata = { title: "Kart kodları | Shiftle yönetim" };

export default function Page() {
  return <CodeList />;
}
