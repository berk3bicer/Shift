import { getShiftNotes, getBranches, getMe } from "@/lib/api-server";
import { todayIso } from "@/lib/date";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import ShiftNotesBoard from "@/components/shiftnotes/ShiftNotesBoard";

export const metadata = {
  title: "Vardiya Defteri | Shiftle",
};

export default async function ShiftNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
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

  const sp = await searchParams;
  
  // Varsayılan olarak bugünü al, query parametresi varsa onu kullan
  const today = todayIso();
  const noteDate = (sp.date as string) || today;

  const initialNotes = await getShiftNotes(branch.id, noteDate);

  return (
    <ShiftNotesBoard
      key={noteDate}
      initialNotes={initialNotes} 
      branch={branch}
      noteDate={noteDate}
      currentUserId={me.userId}
      currentUserRoles={me.roles}
    />
  );
}
