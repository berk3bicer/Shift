import { redirect } from "next/navigation";
import { ApiError, getMe, markNotificationRead } from "@/lib/api-server";
import { notificationTarget } from "@/lib/notification-target";

// Telefon bildirimine dokununca açılan adres (?b=bildirimin kimliği): bildirimi okundu yapar, kişinin
// rolüne göre doğru sayfaya yönlendirir.
export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  let target: string;
  try {
    const id = new URL(req.url).searchParams.get("b");
    // Okundu işareti kaçarsa zil yeni gösterir, sayfa yine açılır.
    const [me] = await Promise.all([getMe(), id && markNotificationRead(id).catch(() => {})]);
    target = notificationTarget(Number(type), me.roles);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e;
    target = "/login?oturum=bitti";
  }
  redirect(target);
}
