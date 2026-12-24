import { Building2 } from "lucide-react";
import { getMe, getMyShifts, getNoteSubjects, getOpenNotes, getShiftNotes } from "@/lib/api-server";
import { addDaysIso, nowWallClock } from "@/lib/date";
import { workingBranch } from "@/lib/staff-branch";
import { NoteCategory } from "@/lib/types";
import { EmptyState, PageHeader } from "@/components/ui";
import StaffNotes from "@/components/staff/StaffNotes";

export const metadata = { title: "Vardiya defteri | Shiftle" };

const DAYS = 7;

// Personel vardiya defteri: şubenin son 7 günlük notları + yeni not.
export default async function StaffNotesPage() {
  const now = nowWallClock();
  const today = now.slice(0, 10);
  const [me, shifts] = await Promise.all([
    getMe(),
    getMyShifts(`${addDaysIso(today, -1)}T00:00:00.000Z`, `${addDaysIso(today, 1)}T00:00:00.000Z`),
  ]);
  const branch = workingBranch(me, shifts, now);
  const from = addDaysIso(today, 1 - DAYS);
  const [notes, open, devices, products] = branch
    ? await Promise.all([
        getShiftNotes(branch.id, from, today),
        getOpenNotes(branch.id).catch(() => []),
        getNoteSubjects(branch.id, NoteCategory.Equipment).catch(() => []),
        getNoteSubjects(branch.id, NoteCategory.Supply).catch(() => []),
      ])
    : [[], [], [], []];

  return (
    <div>
      <PageHeader
        keepDescription
        title="Vardiya defteri"
        description={
          me.branches.length > 1 && branch
            ? `${branch.name} ekibinin birbirine bıraktığı notlar, son ${DAYS} gün.`
            : `Ekibin birbirine bıraktığı notlar, son ${DAYS} gün.`
        }
      />
      {branch ? (
        <StaffNotes
          notes={notes}
          older={open.filter((n) => n.noteDate < from)}
          subjects={{
            [NoteCategory.Equipment]: devices.map((s) => s.subject),
            [NoteCategory.Supply]: products.map((s) => s.subject),
          }}
          branchId={branch.id}
          today={today}
          userId={me.userId}
        />
      ) : (
        <EmptyState
          bordered
          icon={<Building2 />}
          title="Bir şubeye bağlı değilsin"
          description="Yöneticin seni bir şubeye eklediğinde notlar burada görünür."
        />
      )}
    </div>
  );
}
