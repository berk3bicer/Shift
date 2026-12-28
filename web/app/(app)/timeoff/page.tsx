import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { getDecidedTimeOff, getLeaveBalances, getStaff, getTimeOffRequests, getMyTimeOffRequests } from "@/lib/api-server";
import { addDaysIso, todayIso } from "@/lib/date";
import { hasLeft, isOwner } from "@/lib/roles";
import TimeOffBoard from "@/components/timeoff/TimeOffBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "İzinler | Shiftle",
};

// Sunucu tarafında izin taleplerini + oturum sahibini çeker.
// Not: Talep oluşturma backend'de HER ZAMAN login olan kullanıcı adına kaydedilir
// (token'dan; gövdedeki userId yok sayılır). Bu yüzden personel seçici yok — kim
// giriş yaptıysa talep onun adına düşer (gerçeğe uygun optimistic görünüm için ad).
export default async function TimeOffPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const me = await requireAccess(Permission.TimeOff);
  const today = todayIso();
  const { g } = await searchParams;
  const [pending, decided, mine, balances, staff] = await Promise.all([
    getTimeOffRequests(),
    getDecidedTimeOff(addDaysIso(today, -90), addDaysIso(today, 365)), // son üç ay ve gelecek
    getMyTimeOffRequests(),
    getLeaveBalances().catch(() => null),
    getStaff().catch(() => []),
  ]);
  // Kendi taleplerim de listede durur; yöneticininkine işletme sahibi karar verir.
  const team = [...pending, ...decided];
  const requests = [...team, ...mine.filter((m) => !team.some((d) => d.id === m.id))];

  return (
    <TimeOffBoard
      initialRequests={requests}
      canDecideOwn={isOwner(me.roles)}
      currentUserId={me.userId}
      currentUserName={me.name}
      balances={balances}
      people={staff
        .filter((s) => (s.canDecide || (s.id === me.userId && isOwner(me.roles))) && !hasLeft(s) && !s.erasedAt)
        .map((s) => ({ id: s.id, name: s.fullName }))}
      initialView={g === "bakiye" ? "balance" : "requests"}
    />
  );
}
