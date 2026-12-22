import QrScan from "@/components/staff/QrScan";

export const metadata = { title: "Giriş-çıkış | Shiftle" };

// QR okutma karşılayıcısı. Oturum yoksa proxy.ts /login'e atar (giriş sonrası kodu yeniden okut).
export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string; t?: string }>;
}) {
  const { b, t } = await searchParams;
  return <QrScan branchId={b ?? null} token={t ?? null} />;
}
