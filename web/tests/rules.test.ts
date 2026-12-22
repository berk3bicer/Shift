import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { unavailabilityFor } from "@/lib/availability";
import { notificationTarget } from "@/lib/notification-target";
import { isPhone, telHref, whatsappHref } from "@/lib/phone";
import { canDecideFor, homePathFor } from "@/lib/roles";
import { workingBranch } from "@/lib/staff-branch";
import { subscriptionNotice } from "@/lib/subscription";
import { daysTone, endingSoon, trialColumns } from "@/lib/trials";
import { RoleType, SubscriptionState, type AdminTenantDto, type AvailabilityDto, type SubscriptionStatus } from "@/lib/types";
import { footerNavFor, navFor } from "@/components/shell/nav";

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

const status = (state: SubscriptionState, daysLeft = 0): SubscriptionStatus => ({
  state,
  daysLeft,
  endsAt: "2027-01-21T11:00:00Z",
  canWrite: state <= SubscriptionState.Grace,
});

test("abonelik: deneme uyarısı yalnız sahibe ve son 7 günde", () => {
  assert.equal(subscriptionNotice(status(SubscriptionState.Trial, 8), true), null);
  assert.match(subscriptionNotice(status(SubscriptionState.Trial, 7), true)!.title, /7 gün/);
  assert.match(subscriptionNotice(status(SubscriptionState.Trial, 1), true)!.title, /son günü/);
  assert.equal(subscriptionNotice(status(SubscriptionState.Trial, 1), false), null);
  assert.equal(subscriptionNotice(status(SubscriptionState.Grace, 3), false), null);
});

test("abonelik: salt okunurken herkes uyarılır, ödeme bağlantısını yalnız sahip görür", () => {
  for (const s of [SubscriptionState.ReadOnly, SubscriptionState.Suspended]) {
    assert.ok(subscriptionNotice(status(s), true)!.link);
    assert.equal(subscriptionNotice(status(s), false)!.link, undefined);
  }
  assert.equal(subscriptionNotice(status(SubscriptionState.Active, 20), true), null);
});

test("abonelik sayfası yalnız sahibin menüsünde", () => {
  const has = (role: string) => navFor([role]).some((g) => g.items.some((i) => i.href === "/abonelik"));
  assert.deepEqual(["Owner", "Manager", "AssistantManager"].map(has), [true, false, false]);
});

test("telefon: arama ve WhatsApp bağlantısı ülke koduyla", () => {
  for (const p of ["0532 123 45 67", "532 123 45 67", "+90 (532) 123 45 67", "0090 532 123 45 67"]) {
    assert.equal(telHref(p), "tel:+905321234567");
    assert.equal(whatsappHref(p), "https://wa.me/905321234567");
  }
  assert.equal(telHref("0212 123 45 67"), "tel:+902121234567");
  assert.equal(whatsappHref("0212 123 45 67"), null); // sabit hat
  assert.deepEqual(["", "0532 123 45 67", "12345", "0532 abc 45 67"].map(isPhone), [true, true, false, false]);
  assert.equal(whatsappHref("+49 151 23456789"), "https://wa.me/4915123456789");
});

test("Bize yaz yalnız sahibin menüsünde, Ayarlar herkeste", () => {
  const hrefs = (role: string) => footerNavFor([role]).map((i) => i.href);
  assert.deepEqual(hrefs("Owner"), ["/bize-yaz", "/settings"]);
  assert.deepEqual(hrefs("Manager"), ["/settings"]);
});

test("deneme takibi: kalan güne göre sütunlar, önce biten üstte", () => {
  const tenant = (name: string, state: SubscriptionState, daysLeft: number, endsAt = `2027-01-${String(daysLeft).padStart(2, "0")}`) =>
    ({ name, status: { ...status(state, daysLeft), endsAt } }) as AdminTenantDto;
  const all = [
    tenant("yirmi", SubscriptionState.Trial, 20),
    tenant("yedi", SubscriptionState.Trial, 7),
    tenant("iki", SubscriptionState.Trial, 2),
    tenant("sekiz", SubscriptionState.Trial, 8),
    tenant("on dört", SubscriptionState.Trial, 14),
    tenant("ödeyen", SubscriptionState.Active, 3),
    tenant("eski", SubscriptionState.ReadOnly, 0, "2026-11-01"),
    tenant("yeni bitti", SubscriptionState.ReadOnly, 0, "2026-12-20"),
    tenant("askıda", SubscriptionState.Suspended, 0),
  ];
  assert.deepEqual(
    trialColumns(all).map((c) => c.tenants.map((t) => t.name)),
    [["iki", "yedi"], ["sekiz", "on dört"], ["yirmi"], ["yeni bitti", "eski"]],
  );
  assert.deepEqual(endingSoon(all).map((t) => t.name), ["iki", "yedi"]);
  assert.deepEqual([3, 4, 7, 8].map(daysTone), ["danger", "warning", "warning", "neutral"]);
});
