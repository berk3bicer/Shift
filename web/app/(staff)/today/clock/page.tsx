import { cookies } from "next/headers";
import { getClockRule, getMe, getMyPulse, getMyTimeClocks } from "@/lib/api-server";
import { addDaysIso, todayIso } from "@/lib/date";
import { PULSE_SKIP_COOKIE } from "@/lib/pulse";
import PulseCard from "@/components/pulse/PulseCard";
import { PageHeader } from "@/components/ui";
import StaffClock from "@/components/staff/StaffClock";

export const metadata = { title: "Giriş / Çıkış | Shiftle" };

// Personel Giriş/Çıkış. branchId /me'den (birincil şube), kayıtlar /timeclocks/mine.
export default async function StaffClockPage() {
  const today = todayIso();
  // Son bir ay yeter (ekranda son 10 kayıt); çıkışı unutulmuş kayıt eskiyse de gelir.
  const [me, records, rule, pulse, jar] = await Promise.all([getMe(), getMyTimeClocks(addDaysIso(today, -31), today, true), getClockRule(), getMyPulse().catch(() => null), cookies()]);
  const ask = pulse && (pulse.score !== null || jar.get(PULSE_SKIP_COOKIE)?.value !== pulse.timeClockId) ? pulse : null;

  return (
    <div>
      <PageHeader title="Giriş / Çıkış" description="Vardiyana başlarken giriş, bitirirken çıkış yap." />
      <StaffClock branchId={me.branchId} initialRecords={records} requireQr={rule.requireQr}>
        {ask && <PulseCard key={ask.timeClockId} pulse={ask} />}
      </StaffClock>
    </div>
  );
}
