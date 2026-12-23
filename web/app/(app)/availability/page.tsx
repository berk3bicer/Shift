import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { getAvailabilities, getPendingAvailabilities, getStaff } from "@/lib/api-server";
import AvailabilityBoard from "@/components/availability/AvailabilityBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Müsaitlik | Shiftle",
};

// Müsaitlik listesi backend'de PER-USER (userId zorunlu) — "tüm ekip" ucu yok.
// Yönetici görünümü için her personelin müsaitliğini çekip birleştiriyoruz.
export default async function AvailabilityPage() {
  await requireAccess(Permission.TimeOff);
  const [everyone, requests] = await Promise.all([getStaff(), getPendingAvailabilities()]);
  const staff = everyone.filter((s) => !s.erasedAt);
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
