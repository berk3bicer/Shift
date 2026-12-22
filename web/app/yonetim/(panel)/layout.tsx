import { redirect } from "next/navigation";
import { API_BASE_URL } from "@/lib/backend";
import { getAdminToken } from "@/lib/admin-session";
import type { AdminMessageDto, AdminTenantDto } from "@/lib/types";
import { AdminShell } from "@/components/admin/AdminShell";

// Kurucunun ekranı. Veri burada bir kez çekilir, bölümler (genel bakış, denemeler, işletmeler,
// mesajlar) aynı listeyi AdminShell'den okur; işlem sonrası router.refresh() hepsini yeniler.
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const token = await getAdminToken();
  if (!token) redirect("/yonetim/giris");
  const get = (path: string) =>
    fetch(`${API_BASE_URL}/api/admin/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  const [tenants, messages] = await Promise.all([get("tenants"), get("messages")]);
  if (tenants.status === 401 || messages.status === 401) redirect("/yonetim/giris");
  if (!tenants.ok || !messages.ok) throw new Error(`Yönetim listesi alınamadı (${tenants.status}, ${messages.status}).`);
  return (
    <AdminShell tenants={(await tenants.json()) as AdminTenantDto[]} messages={(await messages.json()) as AdminMessageDto[]}>
      {children}
    </AdminShell>
  );
}
