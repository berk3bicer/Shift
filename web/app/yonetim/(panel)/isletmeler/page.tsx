import type { Metadata } from "next";
import { TenantList } from "@/components/admin/TenantList";

export const metadata: Metadata = { title: "İşletmeler | Shiftle yönetim" };

export default function Page() {
  return <TenantList />;
}
