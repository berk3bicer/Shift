import { RoleType, type StaffDto } from "./types";

// Rol kuralları (backend: Application/Common/Authorization/AccessPolicy). Buradaki kontroller
// yalnız ekranı sadeleştirir; asıl kapı API'dedir.

export const isOwner = (roles: string[]) => roles.includes("Owner");

// Sahip/yönetici: onay verir, ekibi yönetir, bordro görür.
export function isManager(roles: string[]): boolean {
  return isOwner(roles) || roles.includes("Manager");
}

// Yönetim paneline girebilenler: kıdemli de çizelge, görev ve puantajı panelden yürütür.
export function canOpenPanel(roles: string[]): boolean {
  return isManager(roles) || roles.includes("AssistantManager");
}

// Giriş sonrası ana ekran: panel kullanıcısı /dashboard, personel /today.
export function homePathFor(roles: string[]): string {
  return canOpenPanel(roles) ? "/dashboard" : "/today";
}

type Me = { userId: string; roles: string[] };

// Bu kişi için karar verebilir mi (onay, düzeltme, pasifleştirme)? Sahip herkes için; yönetici
// yalnız kıdemli ve personel için — kendisi ve diğer yöneticiler sahibin işidir.
export function canDecideFor(me: Me, member: Pick<StaffDto, "id" | "roles">): boolean {
  if (isOwner(me.roles)) return true;
  if (!isManager(me.roles) || member.id === me.userId) return false;
  return member.roles.every((r) => r > RoleType.Manager);
}

// Ekipten ayrılmış kişi (davet bekleyen de pasiftir ama ayrılmış değildir). Yeni işe yazılmaz.
export const hasLeft = (m: StaffDto) => !m.isActive && m.inviteAccepted;

// Vardiya/görev atanabilecekler: sahip herkesi, diğerleri yalnız o şubede çalışanları seçer.
export function assignableStaff(me: Me, staff: StaffDto[], branchId: string): StaffDto[] {
  return isOwner(me.roles) ? staff : staff.filter((s) => s.branchIds.includes(branchId));
}
