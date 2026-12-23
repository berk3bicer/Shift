import { roleNameOf, RoleType, type StaffDto } from "./types";

// Şubeler sayfası: panelden o şubeyi görenler. Bütün şubelere bakanlar her satırda tekrarlanmaz, ayrı döner.
const PANEL_ROLES: number[] = [RoleType.Manager, RoleType.Trainer, RoleType.AssistantManager, RoleType.Custom];

export interface BranchViewer { id: string; name: string; role: string }

export function branchViewers(staff: StaffDto[]): { everywhere: BranchViewer[]; of: (branchId: string) => BranchViewer[] } {
  const viewers = staff
    .filter((m) => m.isActive && m.roles.some((r) => PANEL_ROLES.includes(r)))
    .map((m) => ({ m, rank: PANEL_ROLES.findIndex((r) => m.roles.includes(r)) }))
    .sort((a, b) => a.rank - b.rank || a.m.fullName.localeCompare(b.m.fullName, "tr"));
  const view = ({ m }: (typeof viewers)[number]) => ({ id: m.id, name: m.fullName, role: roleNameOf(m) });
  return {
    everywhere: viewers.filter((v) => v.m.allBranches).map(view),
    of: (branchId) => viewers.filter((v) => !v.m.allBranches && v.m.branchIds.includes(branchId)).map(view),
  };
}
