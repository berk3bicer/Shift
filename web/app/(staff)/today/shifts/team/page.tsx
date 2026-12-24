import { Building2 } from "lucide-react";
import { getMe, getTeamSchedule } from "@/lib/api-server";
import { addDaysIso, mondayOf, rangeForWeek, thisMondayIso, todayIso } from "@/lib/date";
import { EmptyState } from "@/components/ui";
import ShiftsHeader from "@/components/staff/ShiftsHeader";
import TeamSchedule from "@/components/staff/TeamSchedule";

export const metadata = { title: "Ekip çizelgesi | Shiftle" };

const PATH = "/today/shifts/team";

/** Adresteki gün hangi haftadaysa onun pazartesisi; bozuk ya da boşsa bu hafta. */
function weekOf(value: string | undefined): string {
  const day = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  return day && !Number.isNaN(day.getTime()) ? mondayOf(day) : thisMondayIso();
}

// Personelin gördüğü ekip çizelgesi (salt okunur): çalıştığı şubenin yayınlanmış haftası.
export default async function TeamSchedulePage({ searchParams }: { searchParams: Promise<{ week?: string; sube?: string }> }) {
  const [sp, me] = await Promise.all([searchParams, getMe()]);
  const main = me.branches.find((b) => b.id === me.branchId) ?? me.branches[0];
  const branch = me.branches.find((b) => b.id === sp.sube) ?? main;
  if (!branch) {
    return (
      <div>
        <ShiftsHeader view={PATH} />
        <EmptyState bordered icon={<Building2 />} title="Bir şubeye eklenmemişsin" description="Yöneticin seni bir şubeye ekleyince ekibin çizelgesi burada görünür." />
      </div>
    );
  }

  const thisWeek = thisMondayIso();
  const weekStart = weekOf(sp.week);
  const { startIso, endIso } = rangeForWeek(weekStart);
  const team = await getTeamSchedule(branch.id, startIso, endIso);
  // Pazar gecesi başlayıp bu haftaya sarkan vardiya önceki haftanındır.
  team.shifts = team.shifts.filter((s) => s.startTime.slice(0, 10) >= weekStart);

  // Bu hafta ve asıl şube adreste yazmaz: çevrimdışı saklanan kopya da bu adrestedir.
  const hrefFor = (week: string, branchId: string) => {
    const qs = new URLSearchParams({ ...(week !== thisWeek && { week }), ...(branchId !== main.id && { sube: branchId }) }).toString();
    return qs ? `${PATH}?${qs}` : PATH;
  };

  return (
    <div>
      <ShiftsHeader view={PATH} />
      <TeamSchedule
        team={team}
        weekStart={weekStart}
        todayStr={todayIso()}
        meId={me.userId}
        branch={branch}
        branches={me.branches.map((b) => ({ ...b, href: hrefFor(weekStart, b.id) }))}
        hrefs={{
          prev: hrefFor(addDaysIso(weekStart, -7), branch.id),
          next: hrefFor(addDaysIso(weekStart, 7), branch.id),
          current: weekStart === thisWeek ? null : hrefFor(thisWeek, branch.id),
        }}
      />
    </div>
  );
}
