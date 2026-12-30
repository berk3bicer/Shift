import { PilotProvider } from "@/components/shell/PilotContext";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe, getNotifications, getBranches, ApiError } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { MENU_COOKIE, readMenu } from "@/lib/menu-cookie";
import { canOpenPanel, isOwner, type Access } from "@/lib/roles";
import NotificationBell from "@/components/NotificationBell";
import BranchSwitcher from "@/components/BranchSwitcher";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { SidebarNav } from "@/components/shell/SidebarNav";
import { MenuToggle, Shell } from "@/components/shell/Shell";
import { PhoneBar } from "@/components/shell/PhoneBar";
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
// Kabuk (components/shell/Shell): solda içeriği iterek açılan menü, telefonda üst şerit + alt
// çubuk. Logo ve zil TEK öğe: geniş ekranda menünün başı, telefonda üst şerit. Böylece zil
// (düzenli yoklama) tek örnek kalır.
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
  // Anahtarlar: sunucu, anahtarsız parçayı (<>) istemciye dizi olarak yollar, React uyarır.
  const userCard = (
    <>
      {account && <TrialLink key="deneme" me={account} />}
      <UserCard key="kisi" name={name} role={role} />
    </>
  );

  const initialMenu = readMenu((await cookies()).get(MENU_COOKIE)?.value);

  const side = (
    <>
      <header key="ust" className="flex shrink-0 items-center gap-1 max-sm:fixed max-sm:inset-x-0 max-sm:top-0 max-sm:z-40 max-sm:h-(--shell-top) max-sm:border-b max-sm:border-line max-sm:bg-surface max-sm:pl-[max(0.625rem,env(safe-area-inset-left))] max-sm:pr-[max(0.5rem,env(safe-area-inset-right))] max-sm:pt-[env(safe-area-inset-top)] [--bell-bg:var(--color-surface)] sm:px-3 sm:pt-2.5 sm:[--bell-bg:var(--color-sidebar)] rail:flex-col">
        <Link href="/dashboard" aria-label="Shiftle, Ana Sayfa" className="flex items-center gap-2 rounded-md px-1.5 py-1">
          <ShiftleMark className="size-7" />
          <span className="hidden text-[19px] leading-none text-ink wide:flex"><Wordmark /></span>
        </Link>
        <div className="min-w-0 flex-1 sm:hidden">
          <BranchSwitcher branches={branches} currentId={currentBranchId} compact />
        </div>
        <div className="flex items-center wide:ml-auto rail:flex-col rail:gap-0.5">
          <NotificationBell initialNotifications={notifications} me={access} align="responsive" />
          <MenuToggle />
        </div>
      </header>

      {/* Yan çevrilmiş telefonda yükseklik yetmez: yalnız liste değil, menünün tamamı kayar. */}
      <aside key="menu" id="yan-menu" className="hidden min-h-0 flex-1 flex-col sm:flex [@media(max-height:500px)]:overflow-y-auto">
        <div className="shrink-0 px-3 pt-3">
          <BranchSwitcher branches={branches} currentId={currentBranchId} />
          <CommandMenu me={access} />
        </div>
        <NavScroll className="px-3 pb-3 pt-5 rail:pt-3 [@media(max-height:500px)]:flex-none [@media(max-height:500px)]:overflow-visible">
          <SidebarNav me={access} />
        </NavScroll>
        <div className="shrink-0 border-t border-line p-2">{userCard}</div>
      </aside>
    </>
  );

  return (
    <PilotProvider pilot={account?.pilot === true}>
    <Shell initialMenu={initialMenu} side={side} bar={<PhoneBar key="serit" me={access} userCard={userCard} />}>
      <RefreshOnReturn key="tazele" />
      <main key="icerik" className="mx-auto w-full max-w-[1240px] px-4 pb-10 pt-5 sm:px-6 sm:pb-16 sm:pt-7 lg:px-10 lg:pt-9 print:max-w-none print:p-px">
        <OfflineBar />
        <div className="print:hidden">{account && <AccountNotices me={account} />}</div>
        {children}
      </main>
    </Shell>
    </PilotProvider>
  );
}
