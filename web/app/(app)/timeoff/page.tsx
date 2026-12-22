import { requireManager } from "@/lib/require-manager";
import { getTimeOffRequests, getMyTimeOffRequests } from "@/lib/api-server";
import { isOwner } from "@/lib/roles";
import TimeOffBoard from "@/components/timeoff/TimeOffBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "İzinler | Shiftle",
};

// Sunucu tarafında izin taleplerini + oturum sahibini çeker.
// Not: Talep oluşturma backend'de HER ZAMAN login olan kullanıcı adına kaydedilir
// (token'dan; gövdedeki userId yok sayılır). Bu yüzden personel seçici yok — kim
// giriş yaptıysa talep onun adına düşer (gerçeğe uygun optimistic görünüm için ad).
export default async function TimeOffPage() {
  const me = await requireManager();
  const [decidable, mine] = await Promise.all([getTimeOffRequests(), getMyTimeOffRequests()]);
  // Kendi taleplerim de listede durur; yöneticininkine işletme sahibi karar verir.
  const requests = [...decidable, ...mine.filter((m) => !decidable.some((d) => d.id === m.id))];

  return (
    <TimeOffBoard
      initialRequests={requests}
      canDecideOwn={isOwner(me.roles)}
      currentUserId={me.userId}
      currentUserName={me.name}
    />
  );
}
