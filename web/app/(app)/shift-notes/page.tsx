import { getBranches, getDaySummary, getMe, getNoteSubjects, getOpenNotes, getPositions, getShiftNotes, getStaff, searchNotes } from "@/lib/api-server";
import { todayIso } from "@/lib/date";
import { NOTE_CATEGORY } from "@/lib/notes";
import { Permission } from "@/lib/permissions";
import { assignableStaff, hasLeft, can } from "@/lib/roles";
import { NoteCategory } from "@/lib/types";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import NoteArchive, { type ArchiveFilters } from "@/components/shiftnotes/NoteArchive";
import ShiftNotesBoard from "@/components/shiftnotes/ShiftNotesBoard";

const ARCHIVE_LIMIT = 100; // sunucudaki ListShiftNotesHandler.MaxResults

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
  const sp = await searchParams;
  const one = (key: string) => (typeof sp[key] === "string" ? (sp[key] as string).slice(0, 100) : "");
  const subjects = Promise.all(
    [NoteCategory.Equipment, NoteCategory.Supply].map((c) => getNoteSubjects(branch.id, c).catch(() => [])),
  );

  if (one("view") === "archive") {
    const filters: ArchiveFilters = {};
    if (one("search")) filters.search = one("search");
    if (one("category") in NOTE_CATEGORY) filters.category = one("category");
    if (one("subject")) filters.subject = one("subject");
    const [me, notes, [devices, products]] = await Promise.all([getMe(), searchNotes(branch.id, { ...filters }), subjects]);
    return (
      <NoteArchive
        key={JSON.stringify([branch.id, filters])}
        notes={notes}
        filters={filters}
        limited={notes.length >= ARCHIVE_LIMIT}
        devices={devices}
        products={products}
        branch={branch}
        userId={me.userId}
      />
    );
  }

  const noteDate = /^\d{4}-\d{2}-\d{2}$/.test(one("date")) && !Number.isNaN(Date.parse(one("date"))) ? one("date") : todayIso();
  const [me, notes, open, summary, [devices, products], staff, positions] = await Promise.all([
    getMe(),
    getShiftNotes(branch.id, noteDate),
    noteDate === todayIso() ? getOpenNotes(branch.id).catch(() => []) : [], // geçmiş güne bakarken bugünün işleri karışmasın
    getDaySummary(branch.id, noteDate).catch(() => null),
    subjects,
    getStaff(),
    getPositions(),
  ]);

  return (
    <ShiftNotesBoard
      key={`${branch.id}-${noteDate}`}
      notes={notes}
      openNotes={open.filter((n) => n.noteDate !== noteDate)}
      summary={summary}
      subjects={{
        [NoteCategory.Equipment]: devices.map((s) => s.subject),
        [NoteCategory.Supply]: products.map((s) => s.subject),
      }}
      branch={branch}
      noteDate={noteDate}
      userId={me.userId}
      canDeleteAny={can(me, Permission.ManagerNotes)}
      canOpenTask={can(me, Permission.Tasks)}
      staff={assignableStaff(me, staff, branch.id).filter((s) => !hasLeft(s))}
      positions={positions}
    />
  );
}
