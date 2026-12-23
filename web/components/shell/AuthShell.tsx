import type { ReactNode } from "react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";

// Giriş / kayıt / şifre / davet ekranlarının ortak kabuğu: üstte marka, beyaz kartta
// başlık + açıklama + form, kartın altında ikincil bağlantılar. Her ekran boyunda yalnız form.
// h1 = ekranın başlığı (logo değil) — ekran okuyucu "Tekrar hoş geldin" duyar.
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Kartın altındaki ikincil satır (ör. "Hesabın yok mu? Kayıt ol"). */
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh min-w-0 flex-1 flex-col items-center bg-canvas px-4 py-10 sm:justify-center sm:py-16">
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
  );
}

/** AuthShell içi ikincil bağlantı stili (koyu, altı çizili hover). */
export const authLinkClass =
  "font-medium text-ink underline-offset-4 transition-colors hover:underline";
