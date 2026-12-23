import type { ReactNode } from "react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { cn } from "@/lib/cn";
import { AuthAside } from "./AuthAside";

// Giriş / kayıt / şifre / davet ekranlarının ortak kabuğu: üstte marka, beyaz kartta
// başlık + açıklama + form, kartın altında ikincil bağlantılar. Geniş ekranda sağda
// ürünün kendisi (AuthAside); telefonda ve `plain` ekranlarda yalnız form.
// h1 = ekranın başlığı (logo değil) — ekran okuyucu "Tekrar hoş geldin" duyar.
export function AuthShell({
  title,
  description,
  children,
  footer,
  plain = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Kartın altındaki ikincil satır (ör. "Hesabın yok mu? Kayıt ol"). */
  footer?: ReactNode;
  /** Sağdaki ürün görünümü olmasın (ör. yönetim girişi). */
  plain?: boolean;
}) {
  return (
    <div className={cn("flex min-h-dvh flex-1 bg-canvas", !plain && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]")}>
    <main className="flex min-w-0 flex-1 flex-col items-center px-4 py-10 sm:justify-center sm:py-16">
      <div className="w-full max-w-[420px] animate-enter">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <ShiftleMark className="size-9" />
          <Wordmark className="text-[26px] text-ink" />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
          <h1 className="text-title text-ink">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </main>
    {!plain && <AuthAside />}
    </div>
  );
}

/** AuthShell içi ikincil bağlantı stili (koyu, altı çizili hover). */
export const authLinkClass =
  "font-medium text-ink underline-offset-4 transition-colors hover:underline";
