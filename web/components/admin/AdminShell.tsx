"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Hourglass, LayoutDashboard, LogOut, MessageSquare, type LucideIcon } from "lucide-react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { cn } from "@/lib/cn";
import { endingSoon } from "@/lib/trials";
import type { AdminMessageDto, AdminTenantDto } from "@/lib/types";
import { TenantModal } from "./TenantModal";

type Admin = { tenants: AdminTenantDto[]; messages: AdminMessageDto[]; openTenant: (id: string) => void };
const AdminContext = createContext<Admin | null>(null);

export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useAdmin yalnız AdminShell içinde çalışır.");
  return admin;
}

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/yonetim", label: "Genel bakış", icon: LayoutDashboard },
  { href: "/yonetim/denemeler", label: "Denemeler", icon: Hourglass },
  { href: "/yonetim/isletmeler", label: "İşletmeler", icon: Building2 },
  { href: "/yonetim/mesajlar", label: "Mesajlar", icon: MessageSquare },
];

// Yönetim kabuğu. Kenar menü espresso: işletme panelinden bir bakışta ayrılır.
// Telefonda menü altta sekme çubuğu olur.
export function AdminShell({ tenants, messages, children }: { tenants: AdminTenantDto[]; messages: AdminMessageDto[]; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = tenants.find((t) => t.id === openId);
  const counts: Record<string, number> = {
    "/yonetim/denemeler": endingSoon(tenants).length,
    "/yonetim/mesajlar": messages.length,
  };

  // Sekmeye geri dönünce liste tazelensin: mesaj ve kullanım bilgisi arkada değişir.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  async function logout() {
    await fetch("/api/yonetim/logout", { method: "POST" }).catch(() => null);
    router.replace("/yonetim/giris");
    router.refresh();
  }

  const logoutButton = (
    <button
      type="button"
      onClick={logout}
      className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-latte transition-colors hover:bg-roast hover:text-foam lg:h-9 lg:w-full"
    >
      <LogOut aria-hidden="true" className="size-[18px]" />
      Oturumu kapat
    </button>
  );
  const brand = (
    <Link href="/yonetim" aria-label="Shiftle yönetim, genel bakış" className="flex items-center gap-2 rounded-md">
      <ShiftleMark variant="onDark" className="size-7" />
      <Wordmark className="text-[19px] text-foam" />
      <span className="text-[13px] text-latte">Yönetim</span>
    </Link>
  );

  return (
    <AdminContext.Provider value={{ tenants, messages, openTenant: setOpenId }}>
      <div className="min-h-dvh bg-canvas pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <header className="flex h-14 items-center justify-between bg-espresso pl-4 pr-1.5 lg:hidden">
          {brand}
          {logoutButton}
        </header>

        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-espresso px-3 py-5 lg:flex">
          <div className="px-2">{brand}</div>
          <nav aria-label="Yönetim menüsü" className="mt-8 flex-1">
            <ul className="space-y-1">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
                        active ? "bg-roast text-foam" : "text-latte hover:bg-roast/60 hover:text-foam",
                      )}
                    >
                      <Icon aria-hidden="true" strokeWidth={1.85} className={cn("size-[18px]", active && "text-accent")} />
                      {label}
                      {counts[href] > 0 && <Count n={counts[href]} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-espresso-line pt-3">{logoutButton}</div>
        </aside>

        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pl-[280px] lg:pt-9">{children}</main>

        <nav
          aria-label="Yönetim menüsü"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="grid grid-cols-4">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-ink" : "text-muted")}
                  >
                    <span className="relative">
                      <Icon aria-hidden="true" strokeWidth={1.85} className="size-5" />
                      {counts[href] > 0 && (
                        <span className="absolute -right-3 -top-1.5">
                          <Count n={counts[href]} />
                        </span>
                      )}
                    </span>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      {open && <TenantModal tenant={open} onClose={() => setOpenId(null)} />}
    </AdminContext.Provider>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold tabular-nums text-espresso">
      {n}
    </span>
  );
}
