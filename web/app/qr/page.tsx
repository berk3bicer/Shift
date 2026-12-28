import QrScan from "@/components/staff/QrScan";
import { getClockRule } from "@/lib/api-server";

export const metadata = { title: "Giriş-çıkış | Shiftle" };

// QR okutma karşılayıcısı. Oturum yoksa proxy.ts /login'e atar (giriş sonrası kodu yeniden okut).
export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string; t?: string }>;
}) {
  const [{ b, t }, rule] = await Promise.all([searchParams, getClockRule()]);
  return <QrScan branchId={b ?? null} token={t ?? null} breakTypes={rule.breakTypes} />;
}
