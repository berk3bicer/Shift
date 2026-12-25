import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, getMe, markNotificationRead } from "@/lib/api-server";
import { BRANCH_COOKIE, BRANCH_COOKIE_MAX_AGE } from "@/lib/branchCookie";
import { notificationBranch, notificationTarget } from "@/lib/notification-target";

// Telefon bildirimine dokununca açılan adres (?b=bildirimin kimliği): bildirimi okundu yapar, kişinin
// rolüne göre doğru sayfaya, bildirimin geçtiği şubeyi seçerek yönlendirir.
export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  let target: string;
  try {
    const id = new URL(req.url).searchParams.get("b");
    // Okundu işareti kaçarsa zil yeni gösterir, sayfa seçili şubeyle yine açılır.
    const [me, read] = await Promise.all([getMe(), id && markNotificationRead(id).catch(() => null)]);
    target = notificationTarget(Number(type), me);
    const branch = notificationBranch(target, read ? read.branchId : null);
    if (branch) (await cookies()).set(BRANCH_COOKIE, branch, { path: "/", maxAge: BRANCH_COOKIE_MAX_AGE });
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e;
    target = "/login?oturum=bitti";
  }
  redirect(target);
}
