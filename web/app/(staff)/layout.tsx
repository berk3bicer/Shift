import { PilotProvider } from "@/components/shell/PilotContext";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe, getMyDocuments, getMyTips, getNotifications, ApiError } from "@/lib/api-server";
import { canOpenPanel, isOwner, type Access } from "@/lib/roles";
import { LayoutDashboard } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import LogoutButton from "@/components/LogoutButton";
import { ChangePasswordButton } from "@/components/ChangePasswordButton";
import NotificationBell from "@/components/NotificationBell";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import BranchSwitcher from "@/components/BranchSwitcher";
import { MENU_COOKIE, readMenu } from "@/lib/menu-cookie";
import { CommandMenu, SearchButton } from "@/components/shell/CommandMenu";
import { NavScroll } from "@/components/shell/NavScroll";
import { MenuToggle, Shell } from "@/components/shell/Shell";
import { SidebarNav } from "@/components/shell/SidebarNav";
import { UserCard } from "@/components/shell/UserCard";
import { roleLabel, type StaffExtras } from "@/components/shell/nav";
import { StaffTabBar } from "@/components/shell/StaffTabBar";
import { AccountNotices } from "@/components/shell/AccountNotices";
import OfflineBar from "@/components/shell/OfflineBar";
import OfflineClockSync from "@/components/staff/OfflineClockSync";
import RefreshOnReturn from "@/components/shell/RefreshOnReturn";
import type { MeResponse, NotificationDto } from "@/lib/types";

// Personel (Staff) kabuğu. Telefonda mobil uygulama gibi: üstte sade başlık (logo + zil + çıkış),
// altta 5 sekmeli gezinme çubuğu. Bilgisayar ve tablette yönetici paneliyle aynı kabuk: solda menü,
// geniş sayfa (panel: varyantı, globals.css). Bu düzen M/O-only uçları (getBranches/getStaff)
// ÇAĞIRMAZ — Staff onlara 403 alır.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  let notifications: NotificationDto[] = [];
  let owner = false;
  let access: Access = { roles: [], permissions: 0 };
  let account: MeResponse | null = null;
  let extras: StaffExtras = { tips: false, documents: false };
  try {
    const me = await getMe();
    // GUARD: Yönetici bu Staff grubuna düşmemeli → kendi paneline.
    if (isOwner(me.roles)) {
      owner = true;
    } else {
      account = me;
      access = { roles: me.roles, permissions: me.permissions };
      const [list, tips, documents] = await Promise.all([getNotifications(), getMyTips().catch(() => []), getMyDocuments().catch(() => [])]);
      notifications = list;
      extras = { tips: tips.length > 0, documents: documents.length > 0 };
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
    throw e;
  }
  if (owner) redirect("/dashboard");

  const role = account ? roleLabel(account) : "";
  const name = account?.name ?? "";
  const branches = account?.branches ?? [];
  const initialMenu = readMenu((await cookies()).get(MENU_COOKIE)?.value);

  // Zil (düzenli yoklama) tek örnek kalsın diye başlık tektir: telefonda üst şerit, panelde menünün başı.
  const side = (
    <>
      <header key="ust" className="fixed inset-x-0 top-0 z-40 h-(--shell-top) shrink-0 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur-md panel:static panel:h-auto panel:border-0 panel:bg-transparent panel:pt-2.5 panel:backdrop-blur-none panel:[--bell-bg:var(--color-sidebar)]">
        <div className="mx-auto flex h-14 max-w-lg items-center gap-1 px-3 panel:h-auto panel:max-w-none panel:rail:flex-col">
          <Link href="/today" aria-label="Shiftle, Bugün" className="flex items-center gap-2 rounded-md px-1.5 py-1">
            <ShiftleMark className="size-7" />
            <span className="flex text-[19px] leading-none text-ink panel:rail:hidden"><Wordmark /></span>
          </Link>
          <div className="ml-auto flex items-center gap-0.5 panel:rail:ml-0 panel:rail:flex-col">
            {canOpenPanel(access) && (
              <ButtonLink href="/dashboard" variant="ghost" size="sm" leftIcon={<LayoutDashboard />} className="panel:hidden!">
                Panel
              </ButtonLink>
            )}
            <SearchButton iconOnly />
            <NotificationBell initialNotifications={notifications} me={access} />
            <ChangePasswordButton className="size-10! panel:hidden!" />
            <LogoutButton className="size-10! panel:hidden!" />
            <MenuToggle />
          </div>
        </div>
      </header>
      <aside key="menu" id="yan-menu" className="hidden min-h-0 flex-1 flex-col panel:flex">
        <div className="shrink-0 px-3 pt-3">
          {branches.length === 1 && <BranchSwitcher branches={branches} currentId={branches[0].id} />}
          <CommandMenu me={access} staff={extras} />
        </div>
        <NavScroll className="px-3 pb-3 pt-5 rail:pt-3">
          <SidebarNav me={access} staff={extras} />
        </NavScroll>
        <div className="shrink-0 border-t border-line p-2">
          <UserCard name={name} role={role} />
        </div>
      </aside>
    </>
  );

  return (
    <PilotProvider pilot={account?.pilot === true}>
    <Shell staff initialMenu={initialMenu} side={side} bar={<StaffTabBar key="serit" />}>
      <RefreshOnReturn key="tazele" keep="/today /today/clock /today/shifts /today/shifts/team" />
      <main key="icerik" className="mx-auto w-full max-w-lg px-4 pb-8 pt-5 panel:max-w-[1240px] panel:px-6 panel:pb-16 panel:pt-7 panel:lg:px-10 panel:lg:pt-9">
        <OfflineBar staff />
        {account && <OfflineClockSync userId={account.userId} />}
        {account && <AccountNotices me={account} />}
        {children}
      </main>
    </Shell>
    </PilotProvider>
  );
}
