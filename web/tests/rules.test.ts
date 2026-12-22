import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { unavailabilityFor } from "@/lib/availability";
import { notificationTarget } from "@/lib/notification-target";
import { canDecideFor, homePathFor } from "@/lib/roles";
import { workingBranch } from "@/lib/staff-branch";
import { RoleType, type AvailabilityDto } from "@/lib/types";
import { navFor } from "@/components/shell/nav";

const TYPES = Array.from({ length: 33 }, (_, i) => i);
const APP = fileURLToPath(new URL("../app/", import.meta.url));

test("bildirim: personel hiçbir türde yönetici sayfasına gönderilmez", () => {
  for (const type of TYPES) assert.match(notificationTarget(type, ["Staff"]), /^\/today/, `tür ${type}`);
});

test("bildirim: sahip personel ekranına gönderilmez (o ekran sahibi panele geri atar)", () => {
  for (const type of TYPES) assert.doesNotMatch(notificationTarget(type, ["Owner"]), /^\/today/, `tür ${type}`);
});

test("bildirim: kıdemli yalnız menüsünde olan panel sayfalarına gider", () => {
  const allowed = navFor(["AssistantManager"]).flatMap((g) => g.items.map((i) => i.href));
  for (const type of TYPES) {
    const target = notificationTarget(type, ["AssistantManager"]);
    assert.ok(target.startsWith("/today") || allowed.includes(target), `tür ${type} → ${target}`);
  }
});

test("bildirim: bütün hedef sayfalar gerçekten var", () => {
  for (const role of ["Owner", "Manager", "AssistantManager", "Staff"])
    for (const type of [...TYPES, 999]) {
      const target = notificationTarget(type, [role]);
      assert.ok(
        existsSync(`${APP}(app)${target}/page.tsx`) || existsSync(`${APP}(staff)${target}/page.tsx`),
        `${role} tür ${type} → ${target}`,
      );
    }
});

test("bildirim: yönetici onay işini panelde, kendi vardiyasını kendi ekranında açar", () => {
  assert.equal(notificationTarget(10, ["Manager"]), "/timeoff");
  assert.equal(notificationTarget(28, ["Manager"]), "/dashboard");
  assert.equal(notificationTarget(13, ["Manager"]), "/today/shifts");
});

const busy = (dayOfWeek: number, startTime: string, endTime: string) =>
  ({ id: "a", userId: "u", dayOfWeek, startTime, endTime, reason: null }) as unknown as AvailabilityDto;
const MONDAY = "2026-07-06";

test("müsaitlik: gündüz vardiyası yalnız kendi gününe bakar", () => {
  assert.equal(unavailabilityFor([busy(1, "13:00:00", "18:00:00")], "u", MONDAY, "09:00", "14:00").length, 1);
  assert.equal(unavailabilityFor([busy(1, "13:00:00", "18:00:00")], "u", MONDAY, "09:00", "13:00").length, 0);
  assert.equal(unavailabilityFor([busy(2, "09:00:00", "18:00:00")], "u", MONDAY, "09:00", "14:00").length, 0);
});

test("müsaitlik: gece vardiyası ertesi günün kaydına da bakar", () => {
  const at = (a: AvailabilityDto, end = "06:00") => unavailabilityFor([a], "u", MONDAY, "22:00", end).length;
  assert.equal(at(busy(1, "20:00:00", "23:00:00")), 1);
  assert.equal(at(busy(2, "00:00:00", "05:00:00")), 1);
  assert.equal(at(busy(2, "08:00:00", "12:00:00")), 0);
  assert.equal(at(busy(1, "01:00:00", "05:00:00")), 0);
  assert.equal(at(busy(2, "00:00:00", "05:00:00"), "00:00"), 0); // tam gece yarısı biten
});

test("yetki: yönetici kendisine ve diğer yöneticilere karar veremez", () => {
  const me = { userId: "m", roles: ["Manager"] };
  assert.equal(canDecideFor(me, { id: "s", roles: [RoleType.Staff] }), true);
  assert.equal(canDecideFor(me, { id: "m", roles: [RoleType.Manager] }), false);
  assert.equal(canDecideFor(me, { id: "x", roles: [RoleType.Manager] }), false);
  assert.equal(canDecideFor({ userId: "o", roles: ["Owner"] }, { id: "x", roles: [RoleType.Manager] }), true);
});

test("giriş sonrası ana sayfa role göre", () => {
  assert.equal(homePathFor(["Staff"]), "/today");
  assert.equal(homePathFor(["AssistantManager"]), "/dashboard");
});

test("personel şubesi: süren vardiyanın şubesi, yoksa birincil şube", () => {
  const me = { branches: [{ id: "a", name: "A" }, { id: "b", name: "B" }] };
  const shift = (branchId: string, start: string, end: string) => ({
    branchId, startTime: `${start}:00.000Z`, endTime: `${end}:00.000Z`,
  });
  const id = (shifts: ReturnType<typeof shift>[], now: string) => workingBranch(me, shifts, now)?.id;
  const inB = shift("b", "2026-12-22T17:00", "2026-12-23T01:00");

  assert.equal(id([], "2026-12-22T10:00"), "a");
  assert.equal(id([inB], "2026-12-22T18:00"), "b");
  assert.equal(id([inB], "2026-12-23T00:30"), "b"); // kapanış gece yarısını geçti
  assert.equal(id([inB], "2026-12-23T09:00"), "a");
  assert.equal(id([shift("c", "2026-12-22T09:00", "2026-12-22T17:00")], "2026-12-22T10:00"), "a"); // kadrosu olmayan şube
  assert.equal(workingBranch({ branches: [] }, [inB], "2026-12-22T18:00"), null);
});
