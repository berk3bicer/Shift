import { requireManager } from "@/lib/require-manager";
import { getAnnouncements, getBranches } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import AnnouncementsBoard from "@/components/announcements/AnnouncementsBoard";

export const metadata = {
  title: "Duyurular | Shiftle",
};

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ yeni?: string }> }) {
  const me = await requireManager();
  const branches = await getBranches();
  if (branches.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  }
  
  const branch = (await selectBranch(branches))!;

  const initialAnnouncements = await getAnnouncements(branch.id);
  
  // Sadece Owner ve Manager duyuru yapabilir
  return (
    <AnnouncementsBoard 
      openNew={(await searchParams).yeni === "1"}
      initialAnnouncements={initialAnnouncements} 
      branch={branch}
      currentUserId={me.userId}
      canAnnounce
    />
  );
}
