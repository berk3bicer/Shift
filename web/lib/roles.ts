import type { MeResponse, StaffDto } from "./types";

// Yetki kuralları sunucudadır (Application/Common/Authorization/AccessPolicy). Buradaki kontroller
// yalnız ekranı sadeleştirir. permissions: kişinin açabildiği işler (bkz. lib/permissions).
export type Access = Pick<MeResponse, "roles" | "permissions">;

export const isOwner = (roles: string[]) => roles.includes("Owner");

// Verilen işlerden en az birini yapabiliyor mu?
export const can = (me: Access, any: number) => (me.permissions & any) !== 0;

// Yönetim paneline girebilenler: rolünde en az bir iş açık olan herkes.
export const canOpenPanel = (me: Access) => me.permissions !== 0;

// Giriş sonrası ana ekran: panel kullanıcısı /dashboard, personel /today.
export const homePathFor = (me: Access) => (canOpenPanel(me) ? "/dashboard" : "/today");

// Saatini ve ücretini görebildiği kişi: kendisi ve karar verdiği kişiler.
export const canSeePay = (me: Pick<MeResponse, "userId">, member: Pick<StaffDto, "id" | "canDecide">) => member.id === me.userId || member.canDecide;

// Ekipten ayrılmış kişi (hesabı açılmamış olan da pasiftir ama ayrılmış değildir). Yeni işe yazılmaz.
export const hasLeft = (m: StaffDto) => !m.isActive && m.inviteAccepted;

// Hesabı açılmamış kişi: ekiptedir, çizelgeye yazılır; e-postası olabilir de olmayabilir de.
export const isPending = (m: StaffDto) => !m.isActive && !m.inviteAccepted && !m.erasedAt;

// Adına izin işlenebilecekler (İzinler sayfası ve çizelge). pending: hesabı yok, bildirim gitmez.
export function leavePeople(me: Pick<MeResponse, "userId" | "roles">, staff: StaffDto[]) {
  return staff
    .filter((s) => (s.canDecide || (s.id === me.userId && isOwner(me.roles))) && !hasLeft(s) && !s.erasedAt)
    .map((s) => ({ id: s.id, name: s.fullName, pending: isPending(s) }));
}
export type LeavePerson = ReturnType<typeof leavePeople>[number];

// Vardiya/görev atanabilecekler: sahip herkesi, diğerleri yalnız o şubede çalışanları seçer.
export function assignableStaff(me: Access, staff: StaffDto[], branchId: string): StaffDto[] {
  return isOwner(me.roles) ? staff : staff.filter((s) => s.branchIds.includes(branchId));
}
