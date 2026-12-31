import type { Metadata } from "next";
import { getSectorPack } from "@/lib/api-server";
import { requireOwner } from "@/lib/require-access";
import SectorSetup from "@/components/setup/SectorSetup";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Hazır kurulum | Shiftle" };

export default async function SectorSetupPage() {
  await requireOwner();
  const pack = await getSectorPack();
  return (
    <>
      <PageHeader title="Hazır kurulum" description="Alanına göre hazır pozisyon, liste, görev ve eğitim kartları. Var olanlara dokunmaz." keepDescription />
      <SectorSetup pack={pack} />
    </>
  );
}
