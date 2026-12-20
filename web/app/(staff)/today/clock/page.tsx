import { getMe, getMyTimeClocks } from "@/lib/api-server";
import { PageHeader } from "@/components/ui";
import StaffClock from "@/components/staff/StaffClock";

export const metadata = { title: "Giriş / Çıkış | Shiftle" };

// Personel Giriş/Çıkış. branchId /me'den (birincil şube), kayıtlar /timeclocks/mine.
export default async function StaffClockPage() {
  const [me, records] = await Promise.all([getMe(), getMyTimeClocks()]);

  return (
    <div>
      <PageHeader title="Giriş / Çıkış" description="Vardiyana başlarken giriş, bitirirken çıkış yap." />
      <StaffClock branchId={me.branchId} initialRecords={records} />
    </div>
  );
}
