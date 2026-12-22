import { requireManager } from "@/lib/require-manager";
import { getAvailabilities, getPendingAvailabilities, getStaff } from "@/lib/api-server";
import AvailabilityBoard from "@/components/availability/AvailabilityBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Müsaitlik | Shiftle",
};

// Müsaitlik listesi backend'de PER-USER (userId zorunlu) — "tüm ekip" ucu yok.
// Yönetici görünümü için her personelin müsaitliğini çekip birleştiriyoruz.
export default async function AvailabilityPage() {
  await requireManager();
  const [staff, requests] = await Promise.all([getStaff(), getPendingAvailabilities()]);
  const lists = await Promise.all(staff.map((s) => getAvailabilities(s.id)));
  const availabilities = lists.flat();

  return (
    <AvailabilityBoard
      initialAvailabilities={availabilities}
      requests={requests}
      staff={staff}
    />
  );
}
