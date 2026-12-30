import { hasLeft } from "./roles";
import type { PositionDto, StaffDto } from "./types";

// Ekip sayfasının düzeni: çizelgedeki gibi pozisyon bandı ve altında kişileri.

export interface TeamGroup {
  position: PositionDto | null; // null = pozisyonu olmayanlar
  members: StaffDto[];
}

export interface TeamGroups {
  groups: TeamGroup[];
  passive: StaffDto[]; // ekipten ayrılanlar
  removed: PositionDto[]; // kaldırılmış ve kimsenin üzerinde kalmadığı pozisyonlar
}

/** Arama boşken boş pozisyonlar da görünür (düzenlenebilsin); aramada yalnız eşleşen kişiler kalır. */
export function teamGroups(staff: StaffDto[], positions: PositionDto[], query = ""): TeamGroups {
  const needle = query.trim().toLocaleLowerCase("tr-TR");
  const found = staff
    .filter((m) => !m.erasedAt)
    .filter((m) => `${m.fullName} ${m.email ?? ""} ${m.positionName ?? ""}`.toLocaleLowerCase("tr-TR").includes(needle))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"));
  const team = found.filter((m) => !hasLeft(m));
  const known = new Set(positions.map((p) => p.id));

  const all: TeamGroup[] = positions.map((position) => ({ position, members: team.filter((m) => m.positionId === position.id) }));
  const without = team.filter((m) => !m.positionId || !known.has(m.positionId));
  if (without.length > 0) all.push({ position: null, members: without });

  return {
    groups: all.filter((g) => g.members.length > 0 || (!needle && g.position?.isActive)),
    passive: found.filter(hasLeft),
    removed: needle ? [] : all.flatMap((g) => (g.position && !g.position.isActive && g.members.length === 0 ? [g.position] : [])),
  };
}
