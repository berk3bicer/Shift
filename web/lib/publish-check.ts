import { formatDayLong, formatTime, shiftDay } from "./date";
import { needsReason } from "./labor-rules";
import { dayOffLabel } from "./schedule-grid";
import { ShiftStatus, type AvailabilityDto, type ScheduleDocumentDto, type ScheduleIssueDto, type ShiftDto, type SkillGapDto, type StaffDto, type TimeOffRequestDto } from "./types";

export interface PublishCheck {
  title: string;
  lines: string[];
}

const byName = (a: string, b: string) => a.localeCompare(b, "tr");
const when = (s: ShiftDto) => `${formatDayLong(s.startTime)} ${formatTime(s.startTime)}–${formatTime(s.endTime)}`;

/** Yayınlamadan önce göze çarpanlar. Hiçbiri yayını durdurmaz; kapı yalnız gerekçe isteyen kanun uyarısıdır (blocking). */
export function publishCheck({ shifts, staff, issues, skills, documents, availabilities, timeOff }: {
  shifts: ShiftDto[]; // açık haftanın bütün vardiyaları
  staff: StaffDto[];
  issues: ScheduleIssueDto[];
  skills: SkillGapDto[];
  documents: ScheduleDocumentDto[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
}) {
  const drafts = shifts.filter((s) => s.status === ShiftStatus.Draft).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const people = new Map(staff.map((m) => [m.id, m]));
  const nameOf = (s: ShiftDto) => people.get(s.userId!)?.fullName ?? s.userFullName ?? "İsimsiz";

  const blocking = issues.filter((i) => i.blocksPublish && needsReason(i));
  const limits = issues.filter((i) => i.isLimit && !blocking.includes(i));
  const checks: PublishCheck[] = [
    { title: "Kimse yazılmamış", lines: drafts.filter((s) => !s.userId).map((s) => `${when(s)}, ${s.positionName}`) },
    {
      title: "İzinli ya da müsait değil",
      lines: drafts.flatMap((s) => {
        const off = s.userId && dayOffLabel(timeOff, availabilities, s.userId, shiftDay(s.startTime), s);
        return off ? [`${nameOf(s)}, ${when(s)}: ${off.full.toLocaleLowerCase("tr")}`] : [];
      }),
    },
    { title: "Kanun sınırı aşılıyor", lines: limits.map((i) => `${i.userFullName}: ${i.message}`) },
    { title: "İşi bilen kimse yok", lines: skills.flatMap((k) => k.gaps.map((g) => `${k.title}, ${formatDayLong(g.start)} ${formatTime(g.start)}–${formatTime(g.end)}`)) },
    { title: "Belgesi eksik", lines: documents.map((d) => `${d.name}: ${d.people.join(", ")}`) },
  ].filter((c) => c.lines.length > 0);

  // Haber yalnız taslağı yayınlanan kişiye gider; hesabı olmayan göremez (sunucudaki PublishWeekHandler ile aynı).
  const reached = new Set<string>();
  const unreached = new Set<string>();
  const seen = new Set<string>();
  for (const s of drafts) {
    if (!s.userId || seen.has(s.userId)) continue;
    seen.add(s.userId);
    (people.get(s.userId)?.isActive === false ? unreached : reached).add(nameOf(s));
  }
  return { draftCount: drafts.length, checks, blocking, reached: [...reached].sort(byName), unreached: [...unreached].sort(byName) };
}
