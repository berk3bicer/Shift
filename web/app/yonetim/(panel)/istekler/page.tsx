import type { Metadata } from "next";
import { RequestList } from "@/components/admin/RequestList";

export const metadata: Metadata = { title: "Fiyat istekleri | Shiftle yönetim" };

export default function Page() {
  return <RequestList />;
}
