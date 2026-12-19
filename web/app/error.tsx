"use client"; // Error boundary'ler Client Component olmak zorunda.

import { useEffect } from "react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import { Button, ButtonLink } from "@/components/ui";

// Kök hata sınırı (app segment). page.tsx / route grupları (auth/app/staff) kendi
// error.tsx'lerine sahip değil → yakalanmayan tüm render hataları buraya düşer.
// Asıl senaryo: kök sayfa getMe()/getBranches() ile backend'e (5203) gider; API
// kapalıysa fetch, ApiError DEĞİL bir network hatası (fetch failed / ECONNREFUSED)
// fırlatır. page.tsx yalnız 401'i login'e yönlendirir, gerisini throw eder → eskiden
// kullanıcı sonsuz "rendering"de asılı kalıyordu. Artık burada anlamlı mesaj + tekrar
// dene (unstable_retry, Next 16.2 — reset DEĞİL) + login'e dönüş gösteriyoruz.
export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-canvas px-6 py-16 text-center">
      <ShiftleMark className="mb-8 size-10" />
      <p className="mb-2 text-label uppercase text-faint">Bağlantı hatası</p>
      <h1 className="text-title text-ink">Sunucuya ulaşılamıyor</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        Bağlantı kurulamadı. Birkaç saniye sonra tekrar dene.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" onClick={() => unstable_retry()}>
          Tekrar dene
        </Button>
        <ButtonLink href="/login" variant="ghost">
          Giriş ekranına dön
        </ButtonLink>
      </div>
    </main>
  );
}
