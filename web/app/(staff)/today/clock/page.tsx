import { cookies } from "next/headers";
import { getMe, getMyPulse, getMyTimeClocks } from "@/lib/api-server";
import { PULSE_SKIP_COOKIE } from "@/lib/pulse";
import PulseCard from "@/components/pulse/PulseCard";
import { PageHeader } from "@/components/ui";
import StaffClock from "@/components/staff/StaffClock";

export const metadata = { title: "Giriş / Çıkış | Shiftle" };

// Personel Giriş/Çıkış. branchId /me'den (birincil şube), kayıtlar /timeclocks/mine.
export default async function StaffClockPage() {
  const [me, records, pulse, jar] = await Promise.all([getMe(), getMyTimeClocks(), getMyPulse().catch(() => null), cookies()]);
  const ask = pulse && (pulse.score !== null || jar.get(PULSE_SKIP_COOKIE)?.value !== pulse.timeClockId) ? pulse : null;

  return (
    <div>
      <PageHeader title="Giriş / Çıkış" description="Vardiyana başlarken giriş, bitirirken çıkış yap." />
      <StaffClock branchId={me.branchId} initialRecords={records}>
        {ask && <PulseCard key={ask.timeClockId} pulse={ask} />}
      </StaffClock>
    </div>
  );
}
