import { getAnnouncements, getBranches, getMe } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import AnnouncementsBoard from "@/components/announcements/AnnouncementsBoard";

export const metadata = {
  title: "Duyurular | Shiftle",
};

export default async function AnnouncementsPage() {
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
  const me = await getMe();

  const initialAnnouncements = await getAnnouncements(branch.id);
  
  // Sadece Owner ve Manager duyuru yapabilir
  const canAnnounce = me.roles.includes("Owner") || me.roles.includes("Manager");

  return (
    <AnnouncementsBoard 
      initialAnnouncements={initialAnnouncements} 
      branch={branch}
      currentUserId={me.userId}
      canAnnounce={canAnnounce}
    />
  );
}
