import { ButtonLink } from "@/components/ui/Button";
import ShiftleMark from "@/components/brand/ShiftleMark";

// 404 — kabuk dışı (kök). Kullanıcıyı köke yollar; kök de role göre doğru ana ekrana
// (yönetici → /dashboard, personel → /today, oturumsuz → /login) yönlendirir.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-canvas px-6 py-16 text-center">
      <ShiftleMark className="mb-8 size-10" />
      <p className="mb-2 text-label uppercase text-faint">Hata 404</p>
      <h1 className="text-title text-ink">Sayfa bulunamadı</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        Aradığın sayfa taşınmış ya da hiç var olmamış olabilir. Ana ekrandan devam edebilirsin.
      </p>
      <ButtonLink href="/" className="mt-6">
        Ana ekrana dön
      </ButtonLink>
    </main>
  );
}
