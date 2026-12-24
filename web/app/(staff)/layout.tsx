import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe, getNotifications, ApiError } from "@/lib/api-server";
import { canOpenPanel, isOwner, type Access } from "@/lib/roles";
import { LayoutDashboard } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import LogoutButton from "@/components/LogoutButton";
import NotificationBell from "@/components/NotificationBell";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { StaffTabBar } from "@/components/shell/StaffTabBar";
import { AccountNotices } from "@/components/shell/AccountNotices";
import OfflineBar from "@/components/shell/OfflineBar";
import RefreshOnReturn from "@/components/shell/RefreshOnReturn";
import type { MeResponse, NotificationDto } from "@/lib/types";

// Personel (Staff) kabuğu — mobil uygulama gibi: üstte sade başlık (logo + zil + çıkış),
// altta 5 sekmeli gezinme çubuğu. Bu düzen M/O-only uçları (getBranches/getStaff)
// ÇAĞIRMAZ — Staff onlara 403 alır.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  let notifications: NotificationDto[] = [];
  let owner = false;
  let access: Access = { roles: [], permissions: 0 };
  let account: MeResponse | null = null;
  try {
    const me = await getMe();
    // GUARD: Yönetici bu Staff grubuna düşmemeli → kendi paneline.
    if (isOwner(me.roles)) {
      owner = true;
    } else {
      account = me;
      access = { roles: me.roles, permissions: me.permissions };
      notifications = await getNotifications();
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
    throw e;
  }
  if (owner) redirect("/dashboard");

  return (
    <div className="min-h-dvh bg-canvas">
      <RefreshOnReturn keep="/today /today/shifts /today/shifts/team" />
      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-lg items-center gap-1 px-3">
          <Link href="/today" aria-label="Shiftle — Bugün" className="flex items-center gap-2 rounded-md px-1.5 py-1">
            <ShiftleMark className="size-7" />
            <Wordmark className="text-[19px] text-ink" />
          </Link>
          <div className="ml-auto flex items-center gap-0.5">
            {canOpenPanel(access) && (
              <ButtonLink href="/dashboard" variant="ghost" size="sm" leftIcon={<LayoutDashboard />}>
                Panel
              </ButtonLink>
            )}
            <NotificationBell initialNotifications={notifications} me={access} />
            <LogoutButton className="size-10!" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5">
        <OfflineBar />
        {account && <AccountNotices me={account} />}
        {children}
      </main>
      <StaffTabBar />
    </div>
  );
}
