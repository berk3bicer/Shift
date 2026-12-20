import { getMe, getMyTimeOffRequests } from "@/lib/api-server";
import { PageHeader } from "@/components/ui";
import StaffTimeOff from "@/components/staff/StaffTimeOff";

export const metadata = { title: "İzin talebi | Shiftle" };

// Personel izin sayfası — kendi talep geçmişini server'da çeker (GET /mine), formu
// client component yönetir. Layout guard 401/rol yönlendirmesini zaten yapıyor.
export default async function StaffTimeOffPage() {
  const [me, requests] = await Promise.all([getMe(), getMyTimeOffRequests()]);

  return (
    <div>
      <PageHeader title="İzin" description="Yeni izin talebi oluştur, önceki taleplerinin durumuna bak." />
      <StaffTimeOff userId={me.userId} initialRequests={requests} />
    </div>
  );
}
