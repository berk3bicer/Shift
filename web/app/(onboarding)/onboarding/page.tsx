import { redirect } from "next/navigation";
import { getMe, getBranches, getSectorPack, ApiError } from "@/lib/api-server";
import { homePathFor, isOwner } from "@/lib/roles";
import OnboardingWizard from "@/components/OnboardingWizard";
import type { BranchDto, SectorPackDto } from "@/lib/types";

// Kurulum sihirbazı — (app) DIŞINDA bilerek: (app) layout şube-seçici/guard'ı çalıştırır,
// oysa yeni sahip henüz şubesiz (getBranches boş → seçici patlar). Onboarding kendi
// sade kabuğunda durur. Sunucuda mevcut şubeyi ve alanın hazır paketini çekip client'a verir →
// yarıda bırakılan kurulum kaldığı yerden devam eder (pakette var olanlar "Zaten var" gelir).
export default async function OnboardingPage() {
  let branches: BranchDto[] = [];
  let pack: SectorPackDto | null = null;
  try {
    const me = await getMe();
    // Staff buraya düşmez (davetle gelir, şubesi vardır) → kendi ana ekranına yolla.
    if (!isOwner(me.roles)) redirect(homePathFor(me));
    branches = await getBranches();
    // Paket okunamazsa kurulum takılmasın: boş başlanır.
    pack = await getSectorPack().catch(() => null);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
    throw e;
  }

  return <OnboardingWizard initialBranches={branches} initialPack={pack} />;
}
