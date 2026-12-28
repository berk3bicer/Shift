import { getMe, getMyLeave, getMyTimeOffRequests } from "@/lib/api-server";
import { ButtonLink, PageHeader } from "@/components/ui";
import StaffTimeOff from "@/components/staff/StaffTimeOff";

export const metadata = { title: "İzin talebi | Shiftle" };

// Personel izin sayfası — kendi talep geçmişini server'da çeker (GET /mine), formu
// client component yönetir. Layout guard 401/rol yönlendirmesini zaten yapıyor.
export default async function StaffTimeOffPage() {
  const [me, requests, leave] = await Promise.all([getMe(), getMyTimeOffRequests(), getMyLeave().catch(() => null)]);

  return (
    <div>
      <PageHeader
        title="İzin"
        description="Yeni izin talebi oluştur, önceki taleplerinin durumuna bak."
        actions={
          <ButtonLink href="/today/availability" variant="secondary" size="sm">
            Müsaitliğim
          </ButtonLink>
        }
      />
      <StaffTimeOff userId={me.userId} initialRequests={requests} leave={leave} />
    </div>
  );
}
