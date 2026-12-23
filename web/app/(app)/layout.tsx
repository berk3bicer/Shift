import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe, getNotifications, getBranches, ApiError } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { canOpenPanel, isOwner, type Access } from "@/lib/roles";
import NotificationBell from "@/components/NotificationBell";
import BranchSwitcher from "@/components/BranchSwitcher";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { SidebarNav } from "@/components/shell/SidebarNav";
import { MobileNav } from "@/components/shell/MobileNav";
import { NavScroll } from "@/components/shell/NavScroll";
import { CommandMenu } from "@/components/shell/CommandMenu";
import { UserCard } from "@/components/shell/UserCard";
import OfflineBar from "@/components/shell/OfflineBar";
import RefreshOnReturn from "@/components/shell/RefreshOnReturn";
import { roleLabel } from "@/components/shell/nav";
import { AccountNotices, TrialLink } from "@/components/shell/AccountNotices";
import type { BranchDto, MeResponse, NotificationDto } from "@/lib/types";

// Korumalı yönetici düzeni (Panel Yeniden Tasarım). Sunucuda /me ile kullanıcıyı çözer
// (token geçersizse 401 → login).
//
// Kabuk: masaüstünde sabit SOL KENAR MENÜ (şube kartı + gruplu menü + kullanıcı), içerik
// sağda sakin kırık beyaz zeminde. Logo+zil şeridi TEK öğe: masaüstünde kenar menünün
// başlığı, mobilde tam genişlik üst çubuk — böylece zil (45 sn polling) tek örnek kalır.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let name = "";
  let notifications: NotificationDto[] = [];
  let branches: BranchDto[] = [];
  let currentBranchId = "";
  let staff = false;
  let account: MeResponse | null = null;
  let needsOnboarding = false;
  try {
    const me = await getMe();
    // GUARD: Staff bu yönetici route grubuna girmemeli. getBranches/getStaff gibi
    // M/O-only uçları çağırmadan ÖNCE yönlendir — yoksa Staff'a 403 → 500 (eski bug).
    if (!canOpenPanel(me)) {
      staff = true;
    } else {
      account = me;
      name = me.name ?? "";
      notifications = await getNotifications();
      branches = await getBranches();
      // Kurulum yapılmamış sahip (0 şube; şubeyi yalnız sahip açar) doğrudan /dashboard yazsa şube seçici boş
      // kalır → kuruluma yolla (Part C emniyet ağı; kök yönlendirmeyle aynı karar).
      if (branches.length === 0 && isOwner(me.roles)) {
        needsOnboarding = true;
      } else {
        currentBranchId = (await selectBranch(branches))?.id ?? "";
      }
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
    throw e;
  }
  if (staff) redirect("/today");
  if (needsOnboarding) redirect("/onboarding");

  const role = account ? roleLabel(account) : "";
  const access: Access = { roles: account?.roles ?? [], permissions: account?.permissions ?? 0 }; // tarayıcıya yalnız gereken gider
  const userCard = (
    <>
      {account && <TrialLink me={account} />}
      <UserCard name={name} role={role} />
    </>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <RefreshOnReturn />
      <header className="print:hidden fixed inset-x-0 top-0 z-40 flex h-(--shell-top) items-center gap-1 border-b border-line bg-surface/90 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-md [--bell-bg:var(--color-surface)] lg:right-auto lg:w-64 lg:border-r lg:bg-sidebar lg:px-3 lg:backdrop-blur-none lg:[--bell-bg:var(--color-sidebar)]">
        <MobileNav
          me={access}
          branchSwitcher={<BranchSwitcher branches={branches} currentId={currentBranchId} />}
          userCard={userCard}
        />
        <Link
          href="/dashboard"
          aria-label="Shiftle — Ana Sayfa"
          className="flex items-center gap-2 rounded-md px-1.5 py-1"
        >
          <ShiftleMark className="size-7" />
          <Wordmark className="text-[19px] text-ink" />
        </Link>
        <div className="ml-auto">
          <NotificationBell initialNotifications={notifications} me={access} align="responsive" />
        </div>
      </header>

      <aside className="print:hidden fixed bottom-0 left-0 top-(--shell-top) z-30 hidden w-64 flex-col border-r border-line bg-sidebar lg:flex">
        <div className="shrink-0 px-3 pt-3">
          <BranchSwitcher branches={branches} currentId={currentBranchId} />
          <CommandMenu me={access} />
        </div>
        <NavScroll className="px-3 pb-3 pt-5">
          <SidebarNav me={access} />
        </NavScroll>
        <div className="shrink-0 border-t border-line p-2">
          {userCard}
        </div>
      </aside>

      {/* Yan çevrilmiş telefonda içerik kameranın altına girmesin. */}
      <div className="pt-(--shell-top) pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:pl-64 lg:pt-0 print:p-0">
        <main className="mx-auto w-full max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-9 print:max-w-none print:p-px">
          <OfflineBar />
          <div className="print:hidden">{account && <AccountNotices me={account} />}</div>
          {children}
        </main>
      </div>
    </div>
  );
}
