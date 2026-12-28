import { redirect } from "next/navigation";
import { API_BASE_URL } from "@/lib/backend";
import { getAdminToken } from "@/lib/admin-session";
import type { AdminCardCodeDto, AdminMessageDto, AdminPriceRequestDto, AdminTenantDto } from "@/lib/types";
import { AdminShell } from "@/components/admin/AdminShell";

// Kurucunun ekranı. Veri burada bir kez çekilir, bölümler (genel bakış, istekler, denemeler,
// işletmeler, mesajlar, kodlar) aynı listeyi AdminShell'den okur; işlem sonrası router.refresh() hepsini yeniler.
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const token = await getAdminToken();
  if (!token) redirect("/yonetim/giris");
  const get = (path: string) =>
    fetch(`${API_BASE_URL}/api/admin/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  const all = await Promise.all([get("tenants"), get("messages"), get("card-codes"), get("price-requests")]);
  if (all.some((r) => r.status === 401)) redirect("/yonetim/giris");
  if (all.some((r) => !r.ok)) throw new Error(`Yönetim listesi alınamadı (${all.map((r) => r.status).join(", ")}).`);
  const [tenants, messages, codes, requests] = all;
  return (
    <AdminShell
      tenants={(await tenants.json()) as AdminTenantDto[]}
      messages={(await messages.json()) as AdminMessageDto[]}
      codes={(await codes.json()) as AdminCardCodeDto[]}
      requests={(await requests.json()) as AdminPriceRequestDto[]}
    >
      {children}
    </AdminShell>
  );
}
