import { formatDayLong, formatTime, shiftDay } from "./date";
import { needsReason } from "./labor-rules";
import { dayOffLabel } from "./schedule-grid";
import { ShiftStatus, type AvailabilityDto, type ScheduleDocumentDto, type ScheduleIssueDto, type ShiftDto, type SkillGapDto, type StaffDto, type TimeOffRequestDto } from "./types";

export interface PublishCheck {
  title: string;
  lines: PublishLine[];
}

/** Aynı kişinin birden çok uyarısı adın altında toplanır (more). */
export interface PublishLine {
  text: string;
  more?: string[];
}

/** İzin denetimi yapılabildi mi: hidden = bakan kişinin izinleri görme yetkisi yok. */
export type LeaveCheck = "ok" | "failed" | "hidden";

const plain = (text: string): PublishLine => ({ text });

function byPerson(entries: { id: string; name: string; text: string }[], sep = ": "): PublishLine[] {
  const people = new Map<string, { name: string; texts: string[] }>();
  for (const e of entries) {
    const known = people.get(e.id);
    if (known) known.texts.push(e.text);
    else people.set(e.id, { name: e.name, texts: [e.text] });
  }
  return [...people.values()].map(({ name, texts }) => (texts.length === 1 ? plain(`${name}${sep}${texts[0]}`) : { text: name, more: texts }));
}

const byName = (a: string, b: string) => a.localeCompare(b, "tr");
const when = (s: ShiftDto) => `${formatDayLong(s.startTime)} ${formatTime(s.startTime)}–${formatTime(s.endTime)}`;

/** Yayınlamadan önce göze çarpanlar. Hiçbiri yayını durdurmaz; kapı yalnız gerekçe isteyen kanun uyarısıdır (blocking). */
export function publishCheck({ shifts, staff, issues, skills, documents, availabilities, timeOff, today }: {
  shifts: ShiftDto[]; // açık haftanın bütün vardiyaları
  staff: StaffDto[];
  issues: ScheduleIssueDto[];
  skills: SkillGapDto[];
  documents: ScheduleDocumentDto[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
  today: string;
}) {
  const drafts = shifts.filter((s) => s.status === ShiftStatus.Draft).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const people = new Map(staff.map((m) => [m.id, m]));
  const plainName = (s: ShiftDto) => people.get(s.userId!)?.fullName ?? s.userFullName ?? "İsimsiz";
  // Aynı adlı iki kişi görevleriyle ayrılır.
  const idsByName = new Map<string, Set<string>>();
  for (const s of drafts) if (s.userId) idsByName.set(plainName(s), (idsByName.get(plainName(s)) ?? new Set()).add(s.userId));
  const nameOf = (s: ShiftDto) => ((idsByName.get(plainName(s))?.size ?? 0) > 1 ? `${plainName(s)} (${people.get(s.userId!)?.positionName ?? s.positionName})` : plainName(s));

  const blocking = issues.filter((i) => i.blocksPublish && needsReason(i));
  const limits = issues.filter((i) => i.isLimit && !blocking.includes(i));
  const checks: PublishCheck[] = [
    { title: "Kimse yazılmamış", lines: drafts.filter((s) => !s.userId).map((s) => plain(`${when(s)}, ${s.positionName}`)) },
    {
      title: "İzinli ya da müsait değil",
      lines: byPerson(drafts.flatMap((s) => {
        const off = s.userId && dayOffLabel(timeOff, availabilities, s.userId, shiftDay(s.startTime), s);
        return off ? [{ id: s.userId!, name: nameOf(s), text: `${when(s)}: ${off.full.toLocaleLowerCase("tr")}` }] : [];
      }), ", "),
    },
    { title: "Kanun sınırı aşılıyor", lines: byPerson(limits.map((i) => ({ id: i.userId, name: i.userFullName, text: i.message }))) },
    { title: "İşi bilen kimse yok", lines: skills.flatMap((k) => k.gaps.map((g) => plain(`${k.title}, ${formatDayLong(g.start)} ${formatTime(g.start)}–${formatTime(g.end)}`))) },
    { title: "Belgesi eksik", lines: documents.map((d) => plain(`${d.name}: ${d.people.join(", ")}`)) },
  ].filter((c) => c.lines.length > 0);

  // Haber yalnız taslağı yayınlanan kişiye gider; hesabı olmayan göremez (sunucudaki PublishWeekHandler ile aynı).
  const reached: string[] = [];
  const unreached: string[] = [];
  const seen = new Set<string>();
  for (const s of drafts) {
    if (!s.userId || seen.has(s.userId)) continue;
    seen.add(s.userId);
    (people.get(s.userId)?.isActive === false ? unreached : reached).push(nameOf(s));
  }
  return {
    drafts: drafts.map((s) => ({ id: s.id, day: shiftDay(s.startTime), color: s.positionColor, who: s.userId ? nameOf(s) : null, position: s.positionName, time: `${formatTime(s.startTime)}–${formatTime(s.endTime)}` })),
    pastCount: drafts.filter((s) => shiftDay(s.startTime) < today).length,
    checks,
    blocking,
    blockingLines: byPerson(blocking.map((i) => ({ id: i.userId, name: i.userFullName, text: i.message }))),
    reached: reached.sort(byName),
    unreached: unreached.sort(byName),
  };
}
