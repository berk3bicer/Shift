import { redirect } from "next/navigation";
import { ApiError, getMe } from "@/lib/api-server";
import { notificationTarget } from "@/lib/notification-target";

// Telefon bildirimine dokununca açılan adres: kişinin rolüne göre doğru sayfaya yönlendirir.
export async function GET(_req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  let target: string;
  try {
    const me = await getMe();
    target = notificationTarget(Number(type), me.roles);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e;
    target = "/login?oturum=bitti";
  }
  redirect(target);
}
