import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { unavailabilityFor } from "@/lib/availability";
import { commonTimes } from "@/lib/common-times";
import { buildDayTimeline, minuteOfDay, splitDay, timelineStatus, timelineTicks, workingNow } from "@/lib/day-timeline";
import { breakClock, breakEndIso, countdownText } from "@/lib/break-timer";
import { againstShift, hoursBreakdown, isPendingClock, lateLeaveMinutes, lateLeaveText } from "@/lib/clock-source";
import { approvalNote, atTime, breakLine, bulkApprovable, buttonsFor, clockState, deductionHint, isExpiredScan, lastRejected, overText, rejectedIds, rejectedText, restingText, tookText, pendingItems, qrLabel, screensSilent } from "@/lib/clock-state";
import { dayWork, tomorrowText } from "@/lib/day-work";
import { atClock, businessDay, pickDay, statusText, tomorrowLines } from "@/lib/day-close";
import { dueFor, findFavorite } from "@/lib/favorites";
import { columnRows, DAY_CODES, filledName, initialPicks, mappingProblem, peopleProblems, personLabel, pickedMonth, previousMonth } from "@/lib/payroll-file";
import { BUSINESS_TYPES, PRICE_NEEDS, businessTypeLabel, needLabels, teamText } from "@/lib/price-request";
import { addedText, applyBody, initialSelection, markAdded, positionIdFor, positionLabel, selectionCount } from "@/lib/sector-pack";
import { notificationBranch, notificationTarget } from "@/lib/notification-target";
import { doneRate, formatAmount, isLate, isOut, limitLabel, parseAmount, repeatLabel, runsOn } from "@/lib/checklist";
import { cardCodeText, matchesCardCode } from "@/lib/card-code";
import { arrivalOptions } from "@/lib/cover";
import { estimateLaborCost } from "@/lib/labor-cost";
import { byDay, dayLabel, dueLabel, isOpenNote, isTracked, taskDraft } from "@/lib/notes";
import { columnChunks, logNotes, logTables } from "@/lib/logbook";
import { myWeeks } from "@/lib/my-weeks";
import { coworkers, shiftTasks, togetherSpan } from "@/lib/shift-day";
import { minBreakMinutes, shiftMinutes } from "@/lib/labor-rules";
import { buildHoursReport } from "@/lib/hours-report";
import { payLines, pickMonth, shiftMonth, weeksWithDays } from "@/lib/hours";
import { contentSecurityPolicy } from "@/lib/csp";
import { stillInside } from "@/lib/timeclock-view";
import { MIN_PASSWORD } from "@/lib/password";
import { isPhone, telHref, whatsappHref } from "@/lib/phone";
import { audienceText, formatScore, nearestScore, overdueThanks, reasonText } from "@/lib/pulse";
import { firstUnpublishedWeek, unreachedNote, weeksToRemind } from "@/lib/publish-reminder";
import { ALL_PERMISSIONS, openPermissions, PERMISSION_GROUPS, Permission, permissionLabels, ROLE_PERMISSIONS, togglePermission } from "@/lib/permissions";
import { canSeePay, hasLeft, homePathFor, isPending, type Access } from "@/lib/roles";
import { branchViewers } from "@/lib/branch-access";
import { isLightTone, POSITION_COLORS, positionTone } from "@/lib/position-color";
import { buildScheduleGrid, checkPlacement, dayOffLabel, gridPeople, newShiftDayNotes, NO_POSITION } from "@/lib/schedule-grid";
import { workingBranch } from "@/lib/staff-branch";
import { teamGroups } from "@/lib/team-groups";
import { cardsFor, dayNo, newcomerProgress } from "@/lib/training";
import { ApiClientError } from "@/lib/api-client";
import { isUnreachable, parseClocks, repeatReason } from "@/lib/offline-clock";
import { KVKK_STATEMENT, KVKK_VERSION, TERMS_STATEMENT } from "@/lib/kvkk";
import { fileProblem, myStateText, personText, sizeText, stateText } from "@/lib/documents";
import { pickSection, progressText } from "@/lib/person-page";
import { isNewPosition, listResult, parseStaffList, rowProblem } from "@/lib/staff-list";
import { planItems, planShifts, planTotal } from "@/lib/week-plan";
import { parseShare, splitTips } from "@/lib/tips";
import { subscriptionNotice } from "@/lib/subscription";
import { daysTone, endingSoon, trialColumns } from "@/lib/trials";
import QRCode from "qrcode";
import { decodeQR } from "qr/decode.js";
import { clockQrUrl, parseClockQr } from "@/lib/clock-qr";
import { NoteCategory, RoleType, SubscriptionState, TimeOffStatus, TimeOffType, type AdminTenantDto, type AvailabilityDto, type OvertimeSummaryDto, type PositionDto, type ShiftDto, type StaffDto, type TaskItemDto, type ChecklistRunSummaryDto, type TrainingCardDto, type TrainingPersonDto, type SubscriptionStatus, type TimeClockDto, type TimeOffRequestDto, type ClockBreakDto, type SectorPackDto } from "@/lib/types";
import { readScreen } from "@/lib/screen-cookie";
import { canOpen, footerNavFor, navFor, roleLabel } from "@/components/shell/nav";
import { dayNote, daysDiffer, dayRows, hasSlip, payrollRows, slipOf } from "@/lib/payroll";
import { grossParts, itemsNet, parseMoney, partsPreview, payable, slipLines, splitParts } from "@/lib/pay";
import { cellMark, legendText, leaveDecision, onDay, openRows, serviceText } from "@/lib/month-end";
import { publishCheck } from "@/lib/publish-check";
import { PaidStepKind, ShiftStatus, TimesheetFlag, type ScheduleIssueDto } from "@/lib/types";

const TYPES = Array.from({ length: 64 }, (_, i) => i);
// Sunucunun /me yanıtı: hazır rolün izinleri ya da özel rolde seçilenler.
const as = (role: string, permissions?: number): Access => ({
  roles: [role],
  permissions: permissions ?? (role === "Owner" ? ALL_PERMISSIONS : ROLE_PERMISSIONS[RoleType[role as keyof typeof RoleType]] ?? 0),
});
const pagesOf = (me: Access) => navFor(me).flatMap((g) => g.items.map((i) => i.href));
const APP = fileURLToPath(new URL("../app/", import.meta.url));

test("bildirim: personel hiçbir türde yönetici sayfasına gönderilmez", () => {
  for (const type of TYPES) assert.match(notificationTarget(type, as("Staff")), /^\/today/, `tür ${type}`);
});

test("bildirim: sahip personel ekranına gönderilmez (o ekran sahibi panele geri atar)", () => {
  for (const type of TYPES) assert.doesNotMatch(notificationTarget(type, as("Owner")), /^\/today/, `tür ${type}`);
});

test("bildirim: kıdemli yalnız menüsünde olan panel sayfalarına gider", () => {
  const allowed = navFor(as("AssistantManager")).flatMap((g) => g.items.map((i) => i.href));
  for (const type of TYPES) {
    const target = notificationTarget(type, as("AssistantManager"));
    assert.ok(target.startsWith("/today") || allowed.includes(target), `tür ${type} → ${target}`);
  }
});

test("bildirim: bütün hedef sayfalar gerçekten var", () => {
  for (const role of ["Owner", "Manager", "AssistantManager", "Trainer", "Staff"])
    for (const type of [...TYPES, 999]) {
      const target = notificationTarget(type, as(role)).split("?")[0]; // sorgu sayfanın içindeki bölümü seçer
      assert.ok(
        existsSync(`${APP}(app)${target}/page.tsx`) || existsSync(`${APP}(staff)${target}/page.tsx`),
        `${role} tür ${type} → ${target}`,
      );
    }
});

test("bildirim: yönetici onay işini panelde, kendi vardiyasını kendi ekranında açar", () => {
  assert.equal(notificationTarget(10, as("Manager")), "/timeoff");
  assert.equal(notificationTarget(28, as("Manager")), "/dashboard");
  assert.equal(notificationTarget(13, as("Manager")), "/today/shifts");
});

test("bildirim: panel sayfası bildirimin şubesiyle açılır, personel ekranında seçim değişmez", () => {
  const open = (type: number, role: string, branchId: string | null | undefined) => notificationBranch(notificationTarget(type, as(role)), branchId);
  assert.equal(open(48, "Owner", "moda"), "moda"); // geç çıkış onayı → Puantaj
  assert.equal(open(46, "Manager", "moda"), "moda");
  assert.equal(open(13, "Manager", "moda"), null); // kendi vardiyası → kendi ekranı
  assert.equal(open(0, "Staff", "moda"), null);
  // Tek şubesi olana ve şubesi yazılmamış eski bildirimde sunucu boş yollar: seçili şube kalır.
  for (const none of [null, undefined]) assert.equal(open(48, "Owner", none), null);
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

test("ücret: kişi kendisininkini ve karar verdiği kişininkini görür", () => {
  const me = { userId: "m" };
  assert.deepEqual([{ id: "m", canDecide: false }, { id: "s", canDecide: true }, { id: "x", canDecide: false }].map((x) => canSeePay(me, x)), [true, true, false]);
});

test("izinler sunucuyla aynı sayıda ve sırada, hepsi rol penceresinde bir kez", () => {
  const source = readFileSync(new URL("../../src/Shift.Domain/Entities/CustomRole.cs", import.meta.url), "utf8");
  const server = Object.fromEntries([...source.matchAll(/^ {4}(\w+) = 1 << (\d+)/gm)].map((m) => [m[1], 1 << Number(m[2])]));
  assert.deepEqual(server, { ...Permission });
  assert.deepEqual(PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.value)).sort((a, b) => a - b), Object.values(Permission));
  for (const [role, body] of source.matchAll(/RoleType\.(AssistantManager|Trainer) => ([^,]+),/g).map((m) => [m[1], m[2]])) {
    const sum: number = [...body.matchAll(/Permission\.(\w+)/g)].reduce((n: number, m) => n | (server as Record<string, number>)[m[1]], 0);
    assert.equal(ROLE_PERMISSIONS[RoleType[role as keyof typeof RoleType]], sum, role);
  }
});

test("özel rol: menüsü ve bildirimleri yalnız seçilen işleri açar", () => {
  const open = ["/dashboard", "/today", "/checklists", "/shift-notes"];
  const own: Partial<Record<number, string[]>> = {
    [Permission.Schedule]: ["/schedule"], [Permission.TimeOff]: ["/timeoff", "/availability"], [Permission.TimeClock]: ["/timeclock", "/cetvel"],
    [Permission.DayClose]: ["/gunu-kapat"],
    [Permission.Team]: ["/ekip"], [Permission.Pay]: ["/payroll", "/avans", "/cetvel"], [Permission.Reports]: ["/reports", "/cetvel"], [Permission.Tips]: ["/tips"],
    [Permission.Tasks]: ["/tasks"], [Permission.Training]: ["/training"], [Permission.Hygiene]: ["/hygiene"],
    [Permission.Announcements]: ["/announcements"], [Permission.Pulse]: ["/pulse"],
    [Permission.Documents]: ["/documents"], [Permission.Stock]: ["/stok"],
  };
  own[Permission.ClockFix] = [...own[Permission.TimeClock]!, "/sube-ekrani"];
  own[Permission.TrainingCards] = own[Permission.Training];
  own[Permission.ClockSettings] = own[Permission.TimeClock];
  for (const item of PERMISSION_GROUPS.flatMap((g) => g.items)) {
    const p = item.value;
    const me = as("Custom", togglePermission(0, item, true)); // dayandığı işle birlikte
    const pages = pagesOf(me);
    assert.equal(homePathFor(me), "/dashboard");
    assert.deepEqual([...pages].sort(), [...open, ...(own[p] ?? [])].sort(), permissionLabels(p)[0]);
    for (const type of TYPES) {
      const target = notificationTarget(type, me);
      assert.ok(target.startsWith("/today") || pages.includes(target), `izin ${p}, tür ${type} → ${target}`);
    }
  }
  assert.equal(canOpen(as("Custom", Permission.Tasks), "/schedule?yeni=1"), false);
  assert.equal(roleLabel({ roles: ["Custom"], roleName: "Vardiya amiri" }), "Vardiya amiri");
});

test("şube ekranı çerezi: id ve anahtar ayrılır, bozuk değer ekran sayılmaz", () => {
  assert.deepEqual(readScreen("a1.b2"), { id: "a1", token: "b2" });
  for (const bad of [undefined, "", "a1", "a1.", ".b2"]) assert.equal(readScreen(bad), null);
});

test("rol penceresi: bağlı iş dayandığıyla birlikte açılır ve kapanır", () => {
  const item = (value: number) => PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.value === value)!;
  const on = togglePermission(Permission.Tasks, item(Permission.ClockFix), true);
  assert.equal(on, Permission.Tasks | Permission.ClockFix | Permission.TimeClock);
  assert.equal(togglePermission(on, item(Permission.ClockFix), false), Permission.Tasks | Permission.TimeClock);
  assert.equal(togglePermission(on, item(Permission.TimeClock), false), Permission.Tasks);
});

test("eğitmen: menüsü, ana sayfası ve bildirimleri kendi sayfalarında kalır", () => {
  assert.equal(homePathFor(as("Trainer")), "/dashboard");
  assert.equal(roleLabel({ roles: ["Trainer"], roleName: null }), "Eğitmen");
  const pages = navFor(as("Trainer")).flatMap((g) => g.items.map((i) => i.href));
  assert.deepEqual([...pages].sort(), ["/checklists", "/dashboard", "/hygiene", "/shift-notes", "/tasks", "/today", "/training"]);
  assert.deepEqual(footerNavFor(as("Trainer")), []);
  for (const type of TYPES) {
    const target = notificationTarget(type, as("Trainer"));
    assert.ok(target.startsWith("/today") || pages.includes(target), `tür ${type} → ${target}`);
  }
});

test("şubeler: her şubeyi kimin gördüğü, bütün şubelere bakan ayrı", () => {
  const person = (fullName: string, role: RoleType, branchIds: string[], allBranches = false, isActive = true) =>
    ({ id: fullName, fullName, roles: [role], branchIds, allBranches, isActive }) as unknown as StaffDto;
  const { everywhere, of } = branchViewers([
    person("Can", RoleType.AssistantManager, ["a"]),
    person("Ece", RoleType.Manager, ["a"]),
    person("Bora", RoleType.Trainer, ["a", "b"], true),
    person("Ali", RoleType.Staff, ["a"]),
    person("Eski", RoleType.Manager, ["a"], false, false),
    person("Sahip", RoleType.Owner, []),
  ]);
  assert.deepEqual(everywhere.map((v) => [v.name, v.role]), [["Bora", "Eğitmen"]]);
  assert.deepEqual(of("a").map((v) => v.name), ["Ece", "Can"]);
  assert.deepEqual(of("b"), []);
});

test("giriş sonrası ana sayfa role göre", () => {
  assert.equal(homePathFor(as("Staff")), "/today");
  assert.equal(homePathFor(as("AssistantManager")), "/dashboard");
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
  const has = (role: string) => navFor(as(role)).some((g) => g.items.some((i) => i.href === "/abonelik"));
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
  const hrefs = (role: string) => footerNavFor(as(role)).map((i) => i.href);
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

test("yasal mola sunucuyla aynı sınırlarda değişir", () => {
  assert.deepEqual([0, 240, 255, 256, 480, 481, 720].map(minBreakMinutes), [0, 15, 15, 30, 30, 60, 60]);
  assert.equal(minBreakMinutes(NaN), 0);
});

test("gece yarısını aşan vardiyanın süresi", () => {
  assert.equal(shiftMinutes("09:00", "17:00"), 480);
  assert.equal(shiftMinutes("20:00", "04:30"), 510);
  assert.equal(shiftMinutes("20:00", "00:00"), 240);
  assert.equal(shiftMinutes("09:00", "09:00"), 0);
});

test("maliyet tahmini otomatik molayı bordro gibi gün başına bir kez düşer", () => {
  const shift = (id: string, day: number, from: number, to: number, userId: string | null = "u") =>
    ({ id, userId, positionId: "p", positionName: "P", startTime: `2027-03-0${day}T${String(from).padStart(2, "0")}:00:00Z`, endTime: `2027-03-0${day}T${to}:00:00Z` }) as ShiftDto;
  const positions = [{ id: "p", hourlyRate: 100 } as PositionDto];
  const rules = { thresholdHours: 45, multiplier: 1.5, breakAfterHours: 6, breakMinutes: 30 };
  const six = [1, 2, 3, 4, 5, 6].map((d) => shift(`s${d}`, d, 12, 20));
  assert.deepEqual(
    [estimateLaborCost(six, positions, rules)].map((c) => [c.hoursPaid, c.overtimeHours, c.total]),
    [[45, 0, 4500]],
  );
  assert.equal(estimateLaborCost(six, positions, { ...rules, breakAfterHours: 0 }).overtimeHours, 3);
  assert.equal(estimateLaborCost([shift("a", 1, 9, 13), shift("b", 1, 14, 18)], positions, rules).hoursPaid, 7.5);
  assert.equal(estimateLaborCost([shift("a", 1, 9, 15)], positions, rules).hoursPaid, 6);
});

test("plan yayını: yalnız seçilen süreye giren haftalar hatırlatılır", () => {
  assert.deepEqual(weeksToRemind("2026-12-24", 3), []); // Perşembe
  assert.deepEqual(weeksToRemind("2026-12-25", 3), ["2026-12-28"]); // Cuma
  assert.deepEqual(weeksToRemind("2026-12-27", 3), ["2026-12-28"]); // Pazar
  assert.deepEqual(weeksToRemind("2026-12-21", 7), ["2026-12-28"]);
  assert.deepEqual(weeksToRemind("2026-12-21", 14), ["2026-12-28", "2027-01-04"]); // yıl dönümü
  assert.deepEqual(weeksToRemind("2026-12-27", 0), []);
});

test("plan yayını: bir vardiyası bile yayınlanmış hafta hatırlatılmaz", () => {
  const s = (day: string, status: number) => ({ startTime: `${day}T09:00:00Z`, status }) as ShiftDto;
  const weeks = ["2026-12-28", "2027-01-04"];
  assert.deepEqual(firstUnpublishedWeek(weeks, [s("2026-12-28", 1), s("2027-01-05", 0), s("2027-01-10", 0)]), { weekStart: "2027-01-04", drafts: 2 });
  assert.deepEqual(firstUnpublishedWeek(weeks, []), { weekStart: "2026-12-28", drafts: 0 });
  assert.equal(firstUnpublishedWeek(weeks, [s("2026-12-29", 1), s("2027-01-10", 3)]), null);
  assert.equal(firstUnpublishedWeek([], []), null);
});

test("vardiya atama: ayrılan kişi listede çıkmaz, davet bekleyen çıkar", () => {
  assert.equal(hasLeft({ isActive: false, inviteAccepted: true } as StaffDto), true);
  assert.equal(hasLeft({ isActive: false, inviteAccepted: false } as StaffDto), false);
  assert.equal(hasLeft({ isActive: true, inviteAccepted: true } as StaffDto), false);
});

test("yerine bul: geliş süresi yalnız başlamış ya da bir saat içinde başlayacak vardiyada sorulur", () => {
  const at = (now: string) => arrivalOptions("2026-12-22T09:00:00Z", "2026-12-22T11:00:00Z", now).map((o) => o.minutes);
  assert.deepEqual(at("2026-12-22T07:59"), []);
  assert.deepEqual(at("2026-12-22T08:20"), [0, 60, 120]); // 30 dk zaten vardiya başından önce
  assert.deepEqual(at("2026-12-22T09:10"), [0, 30, 60]); // 2 saat sonra vardiya bitmiş olur
  assert.deepEqual(at("2026-12-22T10:40"), [0]);
});

test("kontrol listesi: günler Pazartesi'den başlar, sunucuyla aynı", () => {
  assert.equal(runsOn(1, "2026-06-01"), true); // Pazartesi
  assert.equal(runsOn(1, "2026-06-02"), false);
  assert.equal(runsOn(64, "2026-06-07"), true); // Pazar
  assert.deepEqual([0, 127, 31, 96, 5].map(repeatLabel), ["Elle başlatılır", "Her gün", "Hafta içi", "Hafta sonu", "Pzt, Çar"]);
});

test("kontrol listesi: Türkçe ve noktalı sayılar doğru okunur", () => {
  const cases: [string, number | null][] = [
    ["4,5", 4.5], ["4.5", 4.5], ["1.250", 1250], ["1.250,50", 1250.5], [" 12 ", 12], ["-18", -18], ["0", 0],
    ["", null], ["abc", null], ["4,5,6", null], ["1e5", null], ["99999999", null],
  ];
  for (const [text, expected] of cases) assert.equal(parseAmount(text), expected, text);
});

test("kontrol listesi: saati geçen ve tamamlanma oranı", () => {
  assert.equal(isLate({ completedAt: null, dueAt: "2026-06-01T09:00:00Z" }, "2026-06-01T09:01"), true);
  assert.equal(isLate({ completedAt: null, dueAt: "2026-06-01T09:00:00Z" }, "2026-06-01T09:00"), false);
  assert.equal(isLate({ completedAt: "x", dueAt: "2026-06-01T09:00:00Z" }, "2026-06-01T10:00"), false);
  assert.equal(isLate({ completedAt: null, dueAt: null }, "2026-06-01T10:00"), false);
  const run = (checklistId: string, completedAt: string | null) => ({ checklistId, completedAt }) as never;
  assert.deepEqual(doneRate([run("a", "x"), run("a", null), run("b", null)], "a"), { done: 1, total: 2 });
  assert.equal(doneRate([], "a"), null);
});

test("ölçüm sınırı: sunucudaki kural ve metinle aynı", () => {
  assert.deepEqual([5, 0, 5.1, -0.1].map((v) => isOut(v, 0, 5)), [false, false, true, true]);
  assert.equal(isOut(-17, null, -18), true);
  assert.equal(isOut(900, null, null), false);
  assert.equal(limitLabel(0, 5, "°C"), "0 ile 5 °C arası");
  assert.equal(limitLabel(null, -18, "°C"), "en çok -18 °C");
  assert.deepEqual([formatAmount(1250.5, "TL"), formatAmount(1250, "TL"), formatAmount(3.5, "°C"), formatAmount(2, null)], ["1.250,50 TL", "1.250 TL", "3,5 °C", "2"]);
  assert.equal(limitLabel(63.5, null, null), "en az 63,5");
  assert.equal(limitLabel(null, null, "°C"), null);
});

test("hijyen defteri: gün satır, madde sütun; sınır değişirse sütun ayrılır", () => {
  const reading = (value: number, out: boolean, correction: string | null = null) => ({ value, isOut: out, correction, byName: "Can", at: "2026-06-01T06:00:00Z" });
  const item = (text: string, over = {}) => ({
    text, kind: 1, unit: "°C", min: 0, max: 5, isChecked: true, isSkipped: false, note: null, byName: "Ayşe", at: null, photoCount: 0, readings: [], ...over });
  const run = (runId: string, day: string, name: string, items: ReturnType<typeof item>[], checklistId = "a") =>
    ({ runId, checklistId, name, type: 0, day, completedAt: null, items });
  const runs = [
    run("1", "2026-06-01", "Eski ad", [item("Dolap", { readings: [reading(9, true, "Kapı kapatıldı"), reading(4, false)] }), item("Vitrin", { isSkipped: true, note: "Bozuk" }),
      item("Tezgâh", { kind: 0, photoCount: 2 }), item("Çöp", { kind: 0, isChecked: false })]),
    run("2", "2026-06-02", "Yeni ad", [item("Dolap", { max: 4, readings: [reading(4.5, true)] })]),
    run("3", "2026-06-02", "Akşam", [item("Dolap")], "b"),
  ];
  const [evening, morning] = logTables(runs);
  assert.equal(evening.name, "Akşam");
  assert.equal(morning.name, "Yeni ad");
  assert.deepEqual(morning.columns.map((c) => [c.text, c.max]), [["Dolap", 5], ["Vitrin", 5], ["Dolap", 4]]);
  assert.deepEqual(morning.rows.map((r) => r.cells.map((c) => c?.text ?? null)), [["Dolap", "Vitrin", null], [null, null, "Dolap"]]);
  assert.deepEqual(morning.rows[0].people, ["Ayşe", "Can"]);
  assert.deepEqual(morning.rows[0].others, { done: 1, total: 2, photos: 2, missing: ["Çöp"] });
  assert.deepEqual(columnChunks(morning.columns, 2).map((c) => [c.from, c.columns.length]), [[0, 2], [2, 1]]);
  assert.equal(columnChunks([]).length, 1);
  assert.deepEqual(logNotes(runs).map((n) => [n.day, n.item, n.reading?.value ?? null, n.note]), [
    ["2026-06-01", "Dolap", 9, "Kapı kapatıldı"], ["2026-06-01", "Vitrin", null, "Bozuk"], ["2026-06-02", "Dolap", 4.5, null]]);
});

test("vardiya defteri: arıza ve biten ürün hallolana ya da görevi bitene kadar açık", () => {
  const n = { category: NoteCategory.Supply, resolvedAt: null, task: null };
  assert.equal(isOpenNote(n), true);
  assert.equal(isOpenNote({ ...n, resolvedAt: "2026-12-22T08:00:00Z" }), false);
  const task = { id: "t", title: "x", assignee: null, dueDate: null };
  assert.equal(isOpenNote({ ...n, task: { ...task, status: 1 } }), true);
  assert.equal(isOpenNote({ ...n, task: { ...task, status: 2 } }), false);
  assert.equal(isOpenNote({ ...n, category: NoteCategory.Incident }), false);
  assert.deepEqual([0, 1, 2, 3, 4].filter(isTracked), [1, 2]);
});

test("vardiya defteri: nottan görev taslağı", () => {
  const draft = (category: NoteCategory, subject: string | null, content: string) => taskDraft({ category, subject, content });
  assert.deepEqual(draft(NoteCategory.Supply, "Yulaf sütü", ""), { title: "Yulaf sütü siparişi", category: 3, description: null });
  assert.deepEqual(draft(NoteCategory.Equipment, "Öğütücü", "Takılıyor"), { title: "Öğütücü arızası", category: 4, description: "Takılıyor" });
  assert.deepEqual(draft(NoteCategory.Handover, null, "Vitrini sil"), { title: "Vitrini sil", category: 1, description: null });
  assert.equal(draft(NoteCategory.Handover, null, "a".repeat(200)).title.length, 80);
  assert.deepEqual(draft(NoteCategory.Customer, null, "Bir\nİki"), { title: "Bir", category: 1, description: "Bir\nİki" });
});

test("vardiya defteri: gün adları ve gruplama", () => {
  assert.deepEqual(["2026-12-22", "2026-12-21"].map((d) => dayLabel(d, "2026-12-22")), ["Bugün", "Dün"]);
  assert.deepEqual(["2027-01-01T00:00:00Z", "2026-12-31", "2027-01-05"].map((d) => dueLabel(d, "2026-12-31")), ["yarın", "bugün", "5 Oca"]);
  const rows = [{ noteDate: "2026-12-22", k: 1 }, { noteDate: "2026-12-21", k: 2 }, { noteDate: "2026-12-22", k: 3 }];
  assert.deepEqual(byDay(rows).map(([d, l]) => [d, l.map((x) => x.k)]), [["2026-12-22", [1, 3]], ["2026-12-21", [2]]]);
});

test("vardiya nabzı: cevabı kimin göreceği açıkça yazar", () => {
  const p = { managers: ["Burak"], owners: ["Selin"] };
  assert.equal(audienceText(p, false), "Cevabını adınla birlikte şube yöneticisi (Burak) ve işletme sahibi (Selin) görür. Ekip görmez.");
  assert.equal(audienceText(p, true), "Cevabını adınla birlikte yalnız işletme sahibi (Selin) görür.");
  assert.equal(audienceText({ ...p, managers: [] }, false), audienceText(p, true));
});

test("vardiya nabzı: düşük günün yanında plan durur", () => {
  const r = { shiftCount: 5, openShiftCount: 0, missing: [], lateCount: 0 };
  assert.match(reasonText(r), /eksik görünmüyor \(5 vardiya\)/);
  assert.equal(reasonText({ ...r, openShiftCount: 1, missing: ["Can"], lateCount: 2 }), "5 vardiyanın 1 tanesi boştu, Can giriş yapmadı, 2 kişi geç geldi.");
  assert.equal(reasonText({ ...r, openShiftCount: 5 }), "Vardiyaların hepsi boştu.");
  assert.match(reasonText({ ...r, shiftCount: 0 }), /plan yok/);
  assert.deepEqual([1, 1.4, 2.5, 5].map(nearestScore), [1, 1, 3, 5]);
  assert.deepEqual([4, 3.8].map(formatScore), ["4", "3,8"]);
});

test("takdir: bu hafta çalışıp bir aydır teşekkür almayan önce", () => {
  const m = (userId: string, shiftCount: number, lastThankedAt: string | null) => ({ userId, name: userId, shiftCount, lastWorkDate: null, lastThankedAt });
  const team = [m("yeni", 2, "2026-12-01T09:00:00Z"), m("eski", 2, "2026-11-01T09:00:00Z"), m("hic", 1, null), m("hic3", 3, null), m("gelmedi", 0, null)];
  assert.deepEqual(overdueThanks(team, "2026-12-22").map((x) => x.userId), ["hic3", "hic", "eski"]);
});

test("eğitim: yeni gelenin günü, sıradaki işi ve tamamladıkları", () => {
  const card = (id: string, day: number | null, positionId: string | null = null) => ({ id, day, positionId }) as TrainingCardDto;
  const cards = [card("tanış", 1), card("bar", 3, "bar"), card("kasa", 2, "kasa"), card("kapanış", 10), card("sırasız", null)];
  const person = { startedOn: "2026-12-19", positionId: "bar", marks: [{ cardId: "tanış", approvedAt: "x" }, { cardId: "kapanış", approvedAt: null }] } as TrainingPersonDto;
  assert.deepEqual([dayNo("2026-12-22", "2026-12-22"), dayNo("2026-12-19", "2026-12-22")], [1, 4]);
  assert.deepEqual(cardsFor(cards, null).map((c) => c.id), ["tanış", "kapanış", "sırasız"]);
  const p = newcomerProgress(person, cards, "2026-12-22");
  assert.deepEqual([p.day, p.done, p.total, p.due.map((c) => c.id)], [4, 1, 4, ["bar"]]);
});

test("belgeler: durum açıkça yazar", () => {
  const doc = (state: number, expiresOn: string | null = null) => ({ id: "d", typeId: "t", name: "Belge", state, expiresOn, onPaper: false, pending: false, fileCount: 0, hasExpiry: false });
  assert.deepEqual([doc(0), doc(1), doc(1, "2027-03-05"), doc(2, "2027-01-05"), doc(3, "2026-12-01"), doc(4)].map((d) => stateText(d).text),
    ["Eksik", "Var", "Var, 5 Mart 2027 gününe kadar", "5 Ocak 2027 günü doluyor", "Süresi doldu, 1 Aralık 2026", "Bakılmayı bekliyor"]);
  const rejected = { id: "f", name: "a.pdf", contentType: "application/pdf", size: 1, uploadedAt: "", uploadedByName: null, status: 2, proposedExpiresOn: null, rejectNote: "okunmuyor" };
  assert.equal(myStateText({ ...doc(0), files: [rejected] }).text, "Geri çevrildi");
  assert.equal(myStateText({ ...doc(1), files: [rejected] }).text, "Var");
  assert.deepEqual([personText([doc(0), doc(4)]), personText([doc(1), doc(4)]), personText([{ ...doc(1), pending: true }]), personText([doc(1)]), personText([])],
    ["1 belge eksik", "1 belge bakılmayı bekliyor", "1 belge bakılmayı bekliyor", "Tamam", "Belge istenmiyor"]);
});

test("belgeler: yanlış ya da büyük dosya gönderilmeden söylenir", () => {
  assert.equal(fileProblem({ type: "application/pdf", size: 10 * 1024 * 1024 }), null);
  assert.equal(fileProblem({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 }), "Dosya 10 MB'tan büyük.");
  for (const type of ["image/heic", "text/html", "image/svg+xml", ""]) assert.match(fileProblem({ type, size: 5 })!, /^Yalnız PDF/);
  assert.equal(fileProblem({ type: "image/png", size: 0 }), "Dosya boş.");
  assert.deepEqual([sizeText(10), sizeText(245_000), sizeText(1.5 * 1024 * 1024)], ["1 KB", "239 KB", "1,5 MB"]);
});

test("kişi sayfası: açılamayan sekme istenirse ilk sekme gelir, ilerleme yazılır", () => {
  assert.equal(pickSection("belgeler", ["bilgiler", "belgeler"]), "belgeler");
  assert.equal(pickSection("liste", ["bilgiler", "belgeler"]), "bilgiler");
  assert.equal(pickSection(null, ["belgeler"]), "belgeler");
  assert.equal(progressText([{ done: true }, { done: false }, { done: true }]), "3 işin 2 tanesi tamam");
});

test("bahşiş: önizleme sunucuyla aynı payı bulur, kuruş kaybolmaz", () => {
  const split = (amount: number, ...hours: number[]) => splitTips(amount, hours.map((h) => ({ hours: h, points: 1 })));
  // TipTests.Paylar_Havuza_Esit ile aynı örnekler
  assert.deepEqual(split(100, 1, 1, 1), [34, 33, 33]);
  assert.deepEqual(split(100.5, 1, 1, 1), [33.5, 33.5, 33.5]);
  assert.deepEqual(split(0.05, 1, 1), [0.03, 0.02]);
  assert.deepEqual(split(1000, 8, 4, 0), [667, 333, 0]);
  assert.deepEqual(split(1, 1, 5), [0, 1]);
  assert.deepEqual(splitTips(1600, [{ hours: 8, points: 1 }, { hours: 4, points: 1 }, { hours: 8, points: 0.5 }]), [800, 400, 400]);
  assert.deepEqual(splitTips(100, [{ hours: 8, points: 0 }]), [0]);
  const big = splitTips(9_999_999.99, Array.from({ length: 40 }, (_, i) => ({ hours: 900 + i * 1.37, points: 9.75 })));
  assert.equal(Math.round(big.reduce((a, b) => a + b, 0) * 100), 999_999_999);
  assert.deepEqual(["7,5", "7.25", "1.250", "", "abc", "-1"].map(parseShare), [7.5, 7.25, 1250, null, null, null]);
});

test("personel listesi: Excel, CSV, WhatsApp ve düz yazı okunur", () => {
  const known = ["Barista", "Baş Barista", "Kasiyer"];
  const one = (text: string) => parseStaffList(text, known).map((r) => [r.fullName, r.email, r.position].join("|"));
  const ayse = "Ayşe Yılmaz|ayse@kafe.com|Barista";
  assert.deepEqual(one("Ayşe Yılmaz\tayse@kafe.com\tBarista"), [ayse]);
  assert.deepEqual(one("1\tAyşe\tYılmaz\t0532 111 22 33\tayse@kafe.com\tbarista\r\n"), [ayse]);
  assert.deepEqual(one("Sıra\tAd\tSoyad\tTelefon\tE-posta\tGörev\n1\tAyşe\tYılmaz\t05321112233\tayse@kafe.com\tBARİSTA"), [ayse]);
  assert.deepEqual(one("AD SOYAD;E-POSTA;POZİSYON\n\"Ayşe Yılmaz\";ayse@kafe.com;Barista"), [ayse]);
  assert.deepEqual(one("SIRA;ADI;SOYADI;MAIL;UNVAN\n1;Ayşe;Yılmaz;ayse@kafe.com;BARISTA"), [ayse]);
  assert.deepEqual(one("Ayşe Yılmaz, ayse@kafe.com, Barista\n\n  \n"), [ayse]);
  assert.deepEqual(one("1. Ayşe Yılmaz ayse@kafe.com Barista"), [ayse]);
  assert.deepEqual(one("- Ayşe Yılmaz Barista: ayse@kafe.com"), [ayse]);
  assert.deepEqual(one("[22.12.2026 14:03:11] Burak Çelik: Ayşe Yılmaz ayse@kafe.com barista"), [ayse]);
  assert.deepEqual(one("22.12.2026, 14:03 - Burak: Ayşe Yılmaz <ayse@kafe.com> +90 532 111 22 33 Barista"), [ayse]);
  assert.deepEqual(one("Can Er Baş Barista can@kafe.com"), ["Can Er|can@kafe.com|Baş Barista"]);
  assert.deepEqual(one("Can Er\tcan@kafe.com\tGarson"), ["Can Er|can@kafe.com|Garson"]); // yeni pozisyon
  assert.deepEqual(one("Can Er, can@kafe.com, işletme müdürü"), ["Can Er|can@kafe.com|İşletme müdürü"]); // küçük harfle açılmaz
  assert.deepEqual(one("Can\tEr\tcan@kafe.com"), ["Can Er|can@kafe.com|"]);
  assert.deepEqual(one("can@kafe.com"), ["|can@kafe.com|"]);
  assert.deepEqual(one("Can Er 0532 111 22 33"), ["Can Er||"]); // e-postası olmayan da düşmez
  assert.deepEqual(one(""), []);
});

test("personel listesi: satırın eksiği göndermeden önce söylenir", () => {
  const r = (fullName: string, email: string) => ({ fullName, email, position: "" });
  const all = [r("A", "a@kafe.com"), r("B", " A@Kafe.com "), r("", "c@kafe.com"), r("D", ""), r("E", "ayşe@kafe.com"), r("F", "f@kafe"), r("G", "Ekip@Kafe.com")];
  assert.deepEqual(all.map((x) => rowProblem(x, all, ["ekip@kafe.com"])),
    [null, "Bu e-posta listede iki kez var.", "Ad soyad eksik.", null, "E-posta geçersiz.", "E-posta geçersiz.", "Zaten ekipte."]);
  assert.deepEqual([isNewPosition("BARİSTA", ["Barista"]), isNewPosition("Garson", ["Barista"]), isNewPosition(" ", [])], [false, true, false]);
});

test("ilk hafta: vardiya saatleri açılış ve kapanıştan çıkar", () => {
  const s = (a: string, b: string) => planShifts(a, b).map((x) => `${x.label} ${x.start}-${x.end}`);
  assert.deepEqual(s("08:00", "23:00"), ["Açılış 08:00-16:00", "Kapanış 15:00-23:00"]);
  assert.deepEqual(s("09:00", "18:00"), ["Gün boyu 09:00-18:00"]);
  assert.deepEqual(s("08:00", "02:00"), ["Açılış 08:00-17:00", "Kapanış 17:00-02:00"]);
  assert.deepEqual(s("00:00", "00:00"), ["Açılış 00:00-08:00", "Ara 08:00-16:00", "Kapanış 16:00-00:00"]);
  assert.deepEqual([s("", "10:00"), s("10:00", "10:30")], [[], []]);
  for (let o = 0; o < 24; o++) for (let c = 0; c < 24; c++) {
    const list = planShifts(`${String(o).padStart(2, "0")}:00`, `${String(c).padStart(2, "0")}:30`);
    const span = (c * 60 + 30 - o * 60 + 1440) % 1440;
    if (span < 60) continue;
    assert.equal(list[0].startMinute, o * 60);
    assert.equal(list.at(-1)!.startMinute + list.at(-1)!.minutes, o * 60 + span); // kapanışa kadar biri var
    list.slice(1).forEach((x, i) => assert.ok(x.startMinute <= list[i].startMinute + list[i].minutes, `${o}-${c}`)); // arada boşluk yok
  }
});

test("ilk hafta: gece yarısından sonraki vardiya ertesi güne yazılır", () => {
  const shifts = planShifts("08:00", "08:00");
  assert.deepEqual(planItems(1 | 64, shifts, { b: [1, 0, 2], k: [0, 0, 0] }).map((i) => [i.day, i.startTime, i.count]),
    [[0, "08:00:00", 1], [1, "00:00:00", 2], [6, "08:00:00", 1], [0, "00:00:00", 2]]);
  assert.equal(planTotal(planItems(127, planShifts("08:00", "23:00"), { b: [2, 1], k: [1, 1] })), 35);
});

// Onay kaydı yalnız sürümü saklar: metin sürüm artmadan değişirse kimin neyi onayladığı bilinemez.
// Metni değiştirdiysen üç dosyada sürümü artır ve buraya YENİ satır ekle; eskiyi değiştirme.
const KVKK_TEXTS: Record<string, string> = {
  "2026-12-23": "85400ff0ff723044",
  "2026-12-23.2": "31ebeb009de9853c",
  "2026-12-24": "5def368b97e6af59",
  "2026-12-27": "a95fe11c3f835f79",
  "2026-12-28": "af67dbcfb025f32e",
  "2026-12-29": "528083d4afda469c",
  "2026-12-29.2": "58f57dea67462123",
  "2026-12-29.3": "c7d3a94bdf8f15ea",
  "2026-12-30": "17f5b4909289278b",
  "2026-12-30.2": "3c0cc4f1161253fd",
  "2026-12-30.3": "f520e825e4474efa",
  "2027-01-01": "b9a7e7141b9c273a",
  "2027-01-01.2": "5047633e38714140",
  "2027-01-02": "f1e6b8db31244df3",
};

const repoFile = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("kvkk: sürüm API, panel ve sitede aynı", () => {
  assert.equal(repoFile("src/Shift.Application/Common/Services/KvkkText.cs").match(/Version = "([^"]+)"/)?.[1], KVKK_VERSION);
  assert.equal(repoFile("marketing/lib/legal-content.ts").match(/LEGAL_VERSION = "([^"]+)"/)?.[1], KVKK_VERSION);
});

test("kvkk: metin dosyası site ve panelde bire bir aynı", () => {
  assert.equal(repoFile("marketing/lib/legal-content.ts"), repoFile("web/lib/legal-content.ts"));
});

test("kvkk: alan kalın yazının içine konmaz, yoksa ham görünür", () => {
  assert.doesNotMatch(repoFile("web/lib/legal-content.ts"), /\*\*[^*\n]*\{\{[^*\n]*\*\*/);
});

test("kvkk: metinlerden biri değişince sürüm de artar", () => {
  const text = repoFile("marketing/lib/legal-content.ts").replace(/\s+/g, " ");
  assert.ok(text.length > 10000);
  const hash = createHash("sha256").update(text + KVKK_STATEMENT + TERMS_STATEMENT).digest("hex").slice(0, 16);
  assert.equal(hash, KVKK_TEXTS[KVKK_VERSION]);
});

// Pilot modu panelde olduğu gibi sitede de tek anahtardır; kapalı içerik silinmez, bayrakla geri gelir.
test("pilot: ayar verilmezse ücret, bordro ve belge her yerde kapalıdır", () => {
  const flag = repoFile("marketing/lib/pilot.ts");
  assert.match(flag, /NEXT_PUBLIC_PILOT_MODE !== "false"/);
  assert.match(repoFile("src/Shift.API/appsettings.json"), /"OperationsOnly": true/);
  assert.match(repoFile("src/Shift.API/Program.cs"), /GetValue\("Pilot:OperationsOnly", true\)/);
  const deploy = repoFile("deploy/yayinla.sh");
  assert.match(deploy, /pilot=true\n\s+grep -qsx 'Pilot__OperationsOnly=false'/);
  assert.match(deploy, /NEXT_PUBLIC_PILOT_MODE=\$pilot/);
});

test("pilot: kapanan modüller yalnız bayrakla gizlenir, veri yerinde durur", () => {
  const modules = repoFile("marketing/lib/modules.ts");
  assert.match(modules, /PILOT_CLOSED_MODULES = new Set\(\["ay-sonu", "belge-takibi"\]\)/);
  assert.match(modules, /slug: "ay-sonu"/);
  assert.match(modules, /slug: "belge-takibi"/);
  assert.match(modules, /OPERATIONS_ONLY\s*\? ALL_MODULE_PAGES\.filter/);
});

test("pilot: push yeni cihaz adresini rızasız eklemez", () => {
  assert.match(repoFile("src/Shift.Application/Features/Push/PushCommands.cs"), /last != ConsentSource\.Push/);
});

test("fiyat formu: sitedeki seçenekler panel ve API ile aynı", () => {
  const site = repoFile("marketing/lib/price-ask.ts");
  const options = (name: string) =>
    [...site.slice(site.indexOf(`const ${name}`)).split("];")[0].matchAll(/value: (\d+), label: "([^"]+)"/g)].map((m) => ({ value: Number(m[1]), label: m[2] }));
  assert.deepEqual(options("BUSINESS_TYPES"), BUSINESS_TYPES.map(({ value, label }) => ({ value, label })));
  assert.deepEqual(options("PRICE_NEEDS"), PRICE_NEEDS);
  const flags = [...repoFile("src/Shift.Domain/Entities/PriceRequest.cs").matchAll(/^    \w+ = (\d+),$/gm)].map((m) => Number(m[1])).filter(Boolean);
  assert.deepEqual(flags, PRICE_NEEDS.map((n) => n.value));
  assert.deepEqual(needLabels(5), ["Vardiya planı", "Mesai ve ay sonu hesabı"]);
  assert.equal(teamText({ people: 40, branches: 2 }), "40 ve üzeri kişi, 2 şube");
});

test("alanlar: panelin listesi sunucudaki hazır paketlerle bire bir aynı", () => {
  const dir = "src/Shift.Application/Features/Setup/Sectors";
  const code = readdirSync(new URL(`../../${dir}`, import.meta.url)).map((f) => repoFile(`${dir}/${f}`)).join("\n");
  const enumBody = repoFile("src/Shift.Domain/Entities/Tenant.cs").split("enum BusinessType")[1].split("}")[0];
  const values = new Map([...enumBody.matchAll(/^\s*(\w+) = (\d+),?/gm)].map((m) => [m[1], Number(m[2])]));
  const packs = new Map([...code.matchAll(/SectorPack (\w+) = new\(BusinessType\.(\w+), "([^"]+)"/g)]
    .map((m) => [m[1], { value: values.get(m[2]), label: m[3] }]));
  // Sıra SectorCatalog.All'daki sıradır.
  const order = [...code.split("All =")[1].split("];")[0].matchAll(/\w+\.(\w+)/g)].map((m) => packs.get(m[1]));
  assert.equal(order.length, packs.size);
  assert.deepEqual(BUSINESS_TYPES.map(({ value, label }) => ({ value, label })), order);
  assert.deepEqual([5, 8, 9, 99].map(businessTypeLabel), ["Yeme içme", "Sağlık, spor ve bakım", "Hizmet", undefined]);
});

const sector: SectorPackDto = {
  type: 1, name: "Restoran", note: null, opens: "10:00", closes: "23:00",
  positions: [{ name: "Garson", colorCode: "#0f4c81", exists: true }, { name: "Aşçı", colorCode: null, exists: false }, { name: "Komi", colorCode: null, exists: false }],
  lists: [
    { name: "Mutfak açılışı", type: 0, position: "Aşçı", days: 127, inLogbook: false, items: [], exists: false },
    { name: "Salon", type: 0, position: null, days: 127, inLogbook: false, items: [], exists: true },
  ],
  tasks: [{ title: "Depoyu düzenle", category: 2, position: null, exists: false }],
  cards: [{ title: "İlk gün", day: 1, steps: [], neededOnShift: false, position: null, exists: false }],
};

test("hazır kurulum: baştan hepsi seçili, var olan sayılmaz ve gönderilmez", () => {
  const all = initialSelection(sector);
  assert.equal(selectionCount(all), 5);
  const picked = { ...all, positions: ["İdari", "Komi"], tasks: [] };
  assert.deepEqual(applyBody(sector, picked, ["İdari"]),
    { type: 1, positions: ["Komi", "İdari"], lists: ["Mutfak açılışı"], tasks: [], cards: ["İlk gün"] });
});

test("hazır kurulum: pozisyonu çıkarılan liste herkese düşer", () => {
  const none = { ...initialSelection(sector), positions: [] };
  assert.deepEqual(["Aşçı", "Garson", null].map((n) => positionLabel(sector, none, n)), ["Herkes", "Garson", "Herkes"]);
  assert.equal(positionLabel(sector, initialSelection(sector), "Aşçı"), "Aşçı");
});

test("hazır kurulum: eklenenler var sayılır, sayılar okunur", () => {
  const body = applyBody(sector, initialSelection(sector, ["Kurye"]), ["Kurye"]);
  const after = markAdded(sector, body);
  assert.equal(selectionCount(initialSelection(after)), 0);
  assert.equal(after.positions.at(-1)?.name, "Kurye");
  assert.equal(addedText({ positions: 5, lists: 8, tasks: 0, cards: 6 }), "5 pozisyon, 8 kontrol listesi, 6 eğitim kartı");
  assert.equal(addedText({ positions: 0, lists: 0, tasks: 0, cards: 0 }), null);
});

test("hazır kurulum: pozisyon adı büyük küçük harfe bakmadan eşleşir", () => {
  const positions = [{ id: "1", name: "İdari" }, { id: "2", name: "Aşçı" }];
  assert.deepEqual([" aşçı ", "idari", "Komi", null].map((n) => positionIdFor(positions, n)), ["2", "1", "", ""]);
});

test("kvkk: aydınlatma metni için onay istenmez (Kurul 2026/347)", () => {
  assert.doesNotMatch(KVKK_STATEMENT, /kabul|onay|rıza/i);
});

test("saatlerim: ay seçimi geleceğe ve bozuk adrese kaymaz", () => {
  assert.equal(pickMonth("2026-11", "2026-12-23"), "2026-11");
  for (const bad of ["2027-01", "2026-13", "abc", undefined]) assert.equal(pickMonth(bad, "2026-12-23"), "2026-12");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
});

test("saatlerim: gün kendi haftasına düşer, süren kayıt sayılmaz, sıfır kalem gizlenir", () => {
  const clock = (id: string, inn: string, out: string | null) => ({ id, checkInTime: inn, checkOutTime: out }) as TimeClockDto;
  const weeks = weeksWithDays(
    [{ weekStart: "2026-11-30", totalHours: 8, overtimeHours: 0 }, { weekStart: "2026-12-07", totalHours: 16, overtimeHours: 0 }],
    [clock("pazar", "2026-12-06T09:00:00Z", "2026-12-06T17:00:00Z"), clock("pzt", "2026-12-07T09:00:00Z", "2026-12-07T17:00:00Z"),
      clock("sal", "2026-12-08T18:00:00Z", "2026-12-09T02:00:00Z"), clock("acik", "2026-12-10T09:00:00Z", null)],
  );
  assert.deepEqual(weeks.map((w) => [w.weekStart, w.days.map((d) => d.id)]), [["2026-12-07", ["sal", "pzt"]], ["2026-11-30", ["pazar"]]]);
  const pay = { hourlyRate: 100, overtimeMultiplier: 1.5, normal: 800, overtime: 0, night: 0, weekend: 50, holiday: 0, total: 850 };
  assert.deepEqual(payLines(pay).map((l) => l.label), ["Normal saatler", "Hafta sonu farkı"]);
});

test("pozisyon renkleri: palet birebir korunur, eski parlak renkler ayrı tonlara düşer", () => {
  assert.equal(new Set(POSITION_COLORS.map((c) => c.hex)).size, POSITION_COLORS.length);
  assert.equal(new Set(POSITION_COLORS.map((c) => c.code)).size, POSITION_COLORS.length);
  for (const c of POSITION_COLORS) assert.equal(positionTone(c.hex.toUpperCase()), c.hex);
  // Listeden toplu davet bu sekiz rengi sırayla verir (InviteStaffListCommand.Colors).
  const bulk = ["#22C55E", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"].map(positionTone);
  assert.equal(new Set(bulk).size, bulk.length);
  assert.equal(positionTone(null), positionTone("bozuk"));
  // Kartta koyu yazı isteyen tonlar; kalanlarda yazı beyaz.
  assert.deepEqual(POSITION_COLORS.filter((c) => isLightTone(c.hex)).map((c) => c.name), ["Mango Mojito", "Ultimate Gray"]);
});

// ── Çizelge tablosu (lib/schedule-grid) ──
const GRID_DAYS = ["2026-12-21", "2026-12-22"];
const gridShift = (id: string, userId: string | null, positionId: string, day: string, from: string, to: string, endDay = day) =>
  ({ id, branchId: "b", userId, userFullName: userId && `Ad ${userId}`, positionId, positionName: positionId, positionColor: null, startTime: `${day}T${from}:00`, endTime: `${endDay}T${to}:00`, status: 1, notes: null }) as ShiftDto;
const gridStaff = (id: string, positionId: string | null, extra: Partial<StaffDto> = {}) =>
  ({ id, fullName: `Ad ${id}`, positionId, roles: [RoleType.Staff], isActive: true, inviteAccepted: true, branchIds: ["b"], ...extra }) as StaffDto;
const GRID_POSITIONS = ["garson", "komi"].map((id) => ({ id, name: id, colorCode: null, hourlyRate: null, isActive: true })) as PositionDto[];
const gridOf = (shifts: ShiftDto[], staff: StaffDto[]) =>
  buildScheduleGrid({ shifts, people: gridPeople(staff, "b"), positions: GRID_POSITIONS, days: GRID_DAYS, hours: new Map(shifts.map((s) => [s.id, 8])) });

test("çizelge: başka görevde çalışan kişi kendi görevinin altında kalır", () => {
  const { groups } = gridOf(
    [gridShift("1", "a", "garson", GRID_DAYS[0], "08:00", "16:00"), gridShift("2", "a", "komi", GRID_DAYS[1], "08:00", "16:00"), gridShift("3", "a", "komi", GRID_DAYS[1], "18:00", "22:00")],
    [gridStaff("a", "garson"), gridStaff("k", "komi")],
  );
  assert.deepEqual(groups.map((g) => [g.id, g.rows.map((r) => r.userId)]), [["garson", ["a"]], ["komi", ["k"]]]);
  assert.equal(groups[0].rows[0].hours, 24);
  assert.deepEqual(GRID_DAYS.map((d) => groups[0].rows[0].byDay[d].map((s) => s.id)), [["1"], ["2", "3"]]);
});

test("çizelge: açık vardiya üst satıra gider, kişi satırına girmez", () => {
  const { groups, open } = gridOf([gridShift("1", null, "komi", GRID_DAYS[0], "08:00", "16:00")], [gridStaff("k", "komi")]);
  assert.deepEqual(open[GRID_DAYS[0]].map((s) => s.id), ["1"]);
  assert.deepEqual(groups.flatMap((g) => g.rows.map((r) => r.byDay[GRID_DAYS[0]])), [[]]);
});

test("çizelge: ayrılan ve başka şubedeki kişi yalnız vardiyası varsa görünür", () => {
  const team = [gridStaff("eski", "garson", { isActive: false }), gridStaff("uzak", "garson", { branchIds: ["x"] }), gridStaff("sahip", null, { roles: [RoleType.Owner] }), gridStaff("yeni", null)];
  const ids = (shifts: ShiftDto[]) => gridOf(shifts, team).groups.map((g) => [g.id, g.rows.map((r) => r.userId)]);
  assert.deepEqual(ids([]), [[NO_POSITION, ["yeni"]]]);
  assert.deepEqual(ids([gridShift("1", "eski", "garson", GRID_DAYS[0], "08:00", "16:00"), gridShift("2", "uzak", "garson", GRID_DAYS[0], "08:00", "16:00")]), [["garson", ["eski", "uzak"]], [NO_POSITION, ["yeni"]]]);
});

test("çizelge: taşımayı yalnız saat çakışması durdurur", () => {
  const night = gridShift("1", "a", "garson", GRID_DAYS[0], "18:00", "02:00", GRID_DAYS[1]);
  const early = gridShift("2", "b", "garson", GRID_DAYS[1], "01:00", "09:00");
  const later = gridShift("3", "b", "garson", GRID_DAYS[1], "02:00", "10:00");
  const base = { shifts: [night, early, later], staff: [gridStaff("a", "garson"), gridStaff("k", "komi"), gridStaff("y", null)], positions: GRID_POSITIONS, availabilities: [] as AvailabilityDto[], timeOff: [] as TimeOffRequestDto[] };
  const at = (shift: ShiftDto, userId: string | null, dayIso: string, extra = {}) => checkPlacement({ ...base, shift, userId, dayIso, ...extra });

  assert.equal(at(early, "a", GRID_DAYS[1]).blocked, true); // gece vardiyası ertesi güne sarkar
  assert.equal(at(later, "a", GRID_DAYS[1]).blocked, false); // uç uca gelen vardiya çakışmaz
  assert.equal(at(night, "a", GRID_DAYS[0]).blocked, false); // kendisiyle çakışmaz
  assert.equal(at(night, "a", GRID_DAYS[0], { copy: true }).blocked, true); // kopyası çakışır
  assert.equal(at(night, null, GRID_DAYS[1]).blocked, false);
  assert.deepEqual([at(night, "k", GRID_DAYS[1]).startTime, at(night, "k", GRID_DAYS[1]).endTime].map((t) => t.slice(0, 16)), ["2026-12-22T18:00", "2026-12-23T02:00"]);
  // Başka birine geçen vardiya onun görevini alır; aynı kişide, açık vardiyada ve görevi olmayanda değişmez.
  assert.deepEqual([at(night, "k", GRID_DAYS[1]).positionId, at(night, "k", GRID_DAYS[1]).note], ["komi", "komi vardiyası olacak"]);
  const guest = gridShift("4", "a", "komi", GRID_DAYS[0], "08:00", "16:00");
  assert.equal(at(guest, "a", GRID_DAYS[1]).positionId, "komi");
  assert.equal(at(night, null, GRID_DAYS[1]).positionId, "garson");
  assert.equal(at(night, "y", GRID_DAYS[1]).positionId, "garson");

  const leave = [{ userId: "k", startDate: GRID_DAYS[1], endDate: GRID_DAYS[1], status: TimeOffStatus.Approved }] as TimeOffRequestDto[];
  assert.deepEqual([at(night, "k", GRID_DAYS[1], { timeOff: leave }).blocked, at(night, "k", GRID_DAYS[1], { timeOff: leave }).note], [false, "O gün izinli"]);
});

test("çizelge: boş günde her engel, vardiyada yalnız onunla çakışan engel yazılır", () => {
  const off = [{ id: "m", userId: "a", dayOfWeek: 1, startTime: "09:00", endTime: "12:00", status: 1 }] as AvailabilityDto[]; // 21 Aralık 2026 pazartesi
  const label = (shift?: ShiftDto) => dayOffLabel([], off, "a", GRID_DAYS[0], shift);
  assert.deepEqual(label(), { short: "Kısmen müsait", full: "09:00–12:00 müsait değil" });
  assert.equal(label(gridShift("1", "a", "garson", GRID_DAYS[0], "14:00", "22:00")), null);
  assert.equal(label(gridShift("1", "a", "garson", GRID_DAYS[0], "08:00", "16:00"))?.full, "09:00–12:00 müsait değil");
  assert.equal(dayOffLabel([], off, "a", GRID_DAYS[1]), null);
  assert.equal(dayOffLabel([], [{ ...off[0], startTime: "00:00", endTime: "23:59" }], "a", GRID_DAYS[0])?.short, "Müsait değil");
});

const DAY = "2026-12-23";
const dayOf = (now: string, ...list: [id: string, userId: string | null, start: string, end: string, positionId?: string][]) => {
  const shifts = list.map(([id, userId, start, end, positionId = "barista"]) => ({ id, userId, userFullName: userId, positionId, positionName: positionId, positionColor: null, startTime: `${start}:00Z`, endTime: `${end}:00Z` }) as ShiftDto);
  const positions = [{ id: "barista", name: "Barista" }, { id: "komi", name: "Komi" }] as PositionDto[];
  const minute = minuteOfDay(now, DAY);
  const day = buildDayTimeline({ shifts, staff: [], positions, today: DAY, now: minute });
  return { day, status: day && timelineStatus(day.rows, minute) };
};

test("günün çizgisi: açık vardiya üstte, sonra görev ve saat sırası; gece yarısını geçen uzar", () => {
  const { day, status } = dayOf(`${DAY}T12:00`,
    ["1", "ali", `${DAY}T18:00`, "2026-12-24T01:30"],
    ["2", "can", `${DAY}T07:30`, `${DAY}T15:00`, "komi"],
    ["3", "ece", `${DAY}T08:00`, `${DAY}T16:00`],
    ["4", null, `${DAY}T10:00`, `${DAY}T16:00`, "komi"]);
  assert.deepEqual(day!.rows.map((r) => r.name), [null, "ece", "ali", "can"]);
  assert.deepEqual([day!.from, day!.to], [7 * 60, 26 * 60]);
  assert.deepEqual(status, { title: "Şu an 2 kişi vardiyada", next: { at: 15 * 60, text: "can çıkıyor" } });
});

test("günün çizgisi: dünden sarkan vardiya bitene kadar görünür", () => {
  const night = ["1", "ali", "2026-12-22T18:00", `${DAY}T02:00`] as [string, string, string, string];
  const later = ["2", "can", `${DAY}T09:00`, `${DAY}T17:00`] as [string, string, string, string];
  const during = dayOf(`${DAY}T01:00`, night, later);
  assert.equal(during.day!.rows.length, 2);
  assert.equal(during.day!.from, 0);
  const after = dayOf(`${DAY}T02:00`, night, later);
  assert.deepEqual(after.day!.rows.map((r) => r.name), ["can"]);
  assert.deepEqual(after.status, { title: "Şu an vardiyada kimse yok", next: { at: 9 * 60, text: "can geliyor" } });
  assert.deepEqual(dayOf(`${DAY}T18:00`, later).status, { title: "Bugünün vardiyaları bitti", next: null });
  assert.equal(dayOf(`${DAY}T18:00`).day, null);
});

test("günün çizgisi: sırada gelen ve çıkan aynı cümlede, üçten fazlası sayıyla", () => {
  const at15 = (id: string) => [id, id, `${DAY}T15:00`, `${DAY}T23:00`] as [string, string, string, string];
  const morning = ["ali", "ali", `${DAY}T08:00`, `${DAY}T15:00`] as [string, string, string, string];
  const next = (...list: [string, string, string, string][]) => dayOf(`${DAY}T14:00`, ...list).status!.next?.text;
  assert.equal(next(morning, at15("can"), at15("ece")), "can ve ece geliyor, ali çıkıyor");
  assert.equal(next(morning, ...["b", "c", "d", "e"].map(at15)), "4 kişi geliyor, ali çıkıyor");
  assert.equal(next(morning, ["ali2", "ali", `${DAY}T15:00`, `${DAY}T18:00`]), "ali geliyor");
});

test("günün çizgisi: bölünmüş vardiya tek satır", () => {
  assert.equal(dayOf(`${DAY}T08:00`, ["1", "ali", `${DAY}T08:00`, `${DAY}T12:00`], ["2", "ali", `${DAY}T17:00`, `${DAY}T21:00`]).day!.rows.length, 1);
  assert.equal(dayOf(`${DAY}T08:00`, ["1", "ali", `${DAY}T08:00`, `${DAY}T10:00`], ["2", "ali", `${DAY}T17:00`, `${DAY}T21:00`]).day!.rows.length, 1);
});

test("günün çizgisi: şu anın üstüne binen saat etiketi atlanır", () => {
  assert.deepEqual(timelineTicks(480, 960, 2, 610, 0.08), [480, 720, 840, 960]);
  assert.deepEqual(timelineTicks(480, 960, 2, 100, 0.08), [480, 600, 720, 840, 960]);
});

test("günün çizgisi: taslak çalışan sayılmaz, saat aralığı ortaktır", () => {
  const shift = (id: string, status: ShiftStatus, start: string, end: string) =>
    ({ id, userId: id, userFullName: id, positionId: "p", positionName: "Kasa", status, startTime: `${DAY}T${start}:00Z`, endTime: `${DAY}T${end}:00Z` }) as ShiftDto;
  const at = (shifts: ShiftDto[]) => splitDay({ shifts, staff: [], positions: [], today: DAY, now: 720 });
  const day = at([shift("ali", ShiftStatus.Published, "09:00", "15:00"), shift("can", ShiftStatus.Draft, "11:00", "20:00")])!;
  assert.deepEqual([day.from, day.to], [540, 1200]);
  assert.deepEqual([day.rows, day.drafts].map((l) => l.map((r) => r.name)), [["ali"], ["can"]]);
  assert.deepEqual(workingNow(day.rows, 720).map((r) => r.name), ["ali"]);
  assert.equal(at([shift("can", ShiftStatus.Draft, "11:00", "20:00")])!.rows.length, 0);
  assert.equal(at([]), null);
});

test("vardiyalarım: ilk iki hafta hep görünür, sonrakiler yalnız vardiya varsa; onaylı izin güne yazılır", () => {
  const shift = (id: string, day: string, start = "08:00") => ({ id, startTime: `${day}T${start}:00Z`, endTime: `${day}T23:00:00Z` }) as ShiftDto;
  const leave = [
    { status: TimeOffStatus.Approved, startDate: "2026-12-24", endDate: "2026-12-25" },
    { status: TimeOffStatus.Pending, startDate: "2026-12-26", endDate: "2026-12-26" },
  ] as TimeOffRequestDto[];
  const weeks = myWeeks([shift("aksam", "2026-12-22", "17:00"), shift("sabah", "2026-12-22"), shift("uzak", "2027-01-12"), shift("gecen", "2026-12-20")], leave, "2026-12-21");
  assert.deepEqual(weeks.map((w) => [w.start, w.hasShifts]), [["2026-12-21", true], ["2026-12-28", false], ["2027-01-11", true]]);
  assert.deepEqual(weeks[0].days[1].shifts.map((s) => s.id), ["sabah", "aksam"]);
  assert.deepEqual(weeks[0].days.filter((d) => d.onLeave).map((d) => d.iso), ["2026-12-24", "2026-12-25"]);
});

test("ekip: kişi pozisyonunun altında, ayrılan ayrı durur; aramada boş bant çıkmaz", () => {
  const pos = (id: string, isActive = true) => ({ id, name: id, colorCode: null, hourlyRate: null, isActive }) as PositionDto;
  const kisi = (fullName: string, positionId: string | null, extra: Partial<StaffDto> = {}) =>
    ({ id: fullName, fullName, email: "", positionId, positionName: positionId, roles: [4], isActive: true, inviteAccepted: true, branchIds: [], ...extra }) as unknown as StaffDto;
  const staff = [
    kisi("Şule", "Barista"),
    kisi("Can", "Barista", { isActive: false, inviteAccepted: false }), // davet bekliyor: ekiptedir
    kisi("Ali", "Barista", { isActive: false }), // ayrılmış
    kisi("Ece", null, { email: null }),
    kisi("Ufuk", "silinmiş"),
  ];
  const positions = [pos("Barista"), pos("Komi"), pos("Eski", false)];
  const view = (q?: string) => {
    const t = teamGroups(staff, positions, q);
    return [t.groups.map((g) => [g.position?.id ?? null, ...g.members.map((m) => m.fullName)]), t.passive.map((m) => m.fullName), t.removed.map((p) => p.id)];
  };
  assert.deepEqual(view(), [[["Barista", "Can", "Şule"], ["Komi"], [null, "Ece", "Ufuk"]], ["Ali"], ["Eski"]]);
  assert.deepEqual(view(" ŞU "), [[["Barista", "Şule"]], [], []]);
  assert.deepEqual(view("null"), [[], [], []]); // e-postasız kişi "null" aramasıyla çıkmaz
});

test("rapor: hafta ayın içinde kırpılır, kişiler pozisyonunda çoktan aza; kaydı olmayan ayrı yazılır", () => {
  const kisi = (id: string, positionId: string | null, extra: Partial<StaffDto> = {}) =>
    ({ id, fullName: id, positionId, roles: [RoleType.Staff], isActive: true, inviteAccepted: true, ...extra }) as StaffDto;
  const ozet = (userId: string, weeks: [string, number, number][]) =>
    ({ userId, totalHours: weeks.reduce((t, w) => t + w[1], 0), overtimeHours: weeks.reduce((t, w) => t + w[2], 0), weeks: weeks.map(([weekStart, totalHours, overtimeHours]) => ({ weekStart, totalHours, overtimeHours })) }) as unknown as OvertimeSummaryDto;
  const report = buildHoursReport({
    from: "2026-12-01",
    to: "2026-12-31",
    positions: [{ id: "bar", name: "Barista", colorCode: null }, { id: "komi", name: "Komi", colorCode: null }] as PositionDto[],
    staff: [
      kisi("Az", "bar"),
      kisi("Çok", "bar"),
      kisi("Ayrılan", null, { isActive: false }), // ayrıldı ama o ay çalıştı: toplamda kalır
      kisi("Gelmeyen", "komi"),
      kisi("Davetli", "komi", { isActive: false, inviteAccepted: false, email: "davetli@ornek.com" }), // henüz başlamamış olabilir
      kisi("Epostasız", "komi", { isActive: false, inviteAccepted: false, email: null }),
      kisi("Sahip", null, { roles: [RoleType.Owner] }),
    ],
    summaries: [ozet("Az", [["2026-11-30", 10, 0]]), ozet("Çok", [["2026-11-30", 48, 3], ["2026-12-28", 20, 0]]), ozet("Ayrılan", [["2026-12-07", 5, 0]]), ozet("Gelmeyen", [])],
  });
  assert.deepEqual(report.weeks.map((w) => [w.from.slice(5), w.to.slice(5), w.total, w.overtime]), [
    ["12-01", "12-06", 58, 3], ["12-07", "12-13", 5, 0], ["12-14", "12-20", 0, 0], ["12-21", "12-27", 0, 0], ["12-28", "12-31", 20, 0],
  ]);
  assert.deepEqual(report.groups.map((g) => [g.name, ...g.people.map((p) => p.name)]), [["Barista", "Çok", "Az"], ["Pozisyonu yok", "Ayrılan"]]);
  assert.deepEqual([report.total, report.overtime, report.missing], [83, 3, ["Epostasız", "Gelmeyen"]]);
});

// ── Giriş-çıkış QR'ı ──

const CLOCK_CODE = { branchId: "3f2c1a77-0f4e-4b52-9d0c-6f1f2a9b7c11", token: "89412345.dyxPPQ5PUkudDG8fKpt8EQ.Ab_-9xYz01Qw23Er" };

test("qr: ekranda gösterdiğimiz kod uygulamanın okuyucusuyla okunur", () => {
  const { modules } = QRCode.create(clockQrUrl("https://panel.shiftle.example", CLOCK_CODE), { errorCorrectionLevel: "M" });
  const scale = 6, quiet = 4, side = (modules.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const row = Math.floor(y / scale) - quiet, col = Math.floor(x / scale) - quiet;
    const dark = row >= 0 && col >= 0 && row < modules.size && col < modules.size && modules.get(row, col);
    if (dark) data.fill(0, (y * side + x) * 4, (y * side + x) * 4 + 3);
  }
  assert.deepEqual(parseClockQr(decodeQR({ width: side, height: side, data })), CLOCK_CODE);
});

test("qr: başka kodlar giriş-çıkış sayılmaz", () => {
  for (const text of ["", "merhaba", "https://menu.example/kafe", "https://a.example/qr", "https://a.example/qr?b=1", "https://a.example/baska?b=1&t=2", "WIFI:S:Kafe;T:WPA;P:x;;"])
    assert.equal(parseClockQr(text), null, text);
});

test("bugünün işleri: geciken üstte, biten altta, ileri tarihli görev yok", () => {
  const run = (id: string, x: Partial<ChecklistRunSummaryDto>) =>
    ({ id, checklistName: id, completedAt: null, dueAt: null, checkedCount: 1, totalCount: 4, ...x }) as ChecklistRunSummaryDto;
  const task = (id: string, x: Partial<TaskItemDto>) =>
    ({ id, title: id, status: 0, priority: 1, dueDate: null, assignedUserName: null, assignedPositionName: null, ...x }) as TaskItemDto;
  const work = dayWork(
    [run("kapanış", {}), run("açılış", { completedAt: "2026-12-23T08:00:00" }), run("öğle", { dueAt: "2026-12-23T12:00:00" })],
    [
      task("dünkü", { dueDate: "2026-12-22T00:00:00Z", assignedUserName: "Ayşe" }),
      task("yarınki", { dueDate: "2026-12-24T00:00:00Z" }),
      task("biten", { status: 2 }),
      task("tarihsiz", { priority: 3 }),
      task("bugünkü", { dueDate: "2026-12-23T00:00:00Z", assignedPositionName: "Barista" }),
    ],
    "2026-12-23",
    "2026-12-23T14:00",
  );
  assert.deepEqual(work.map((w) => [w.title, w.state]), [
    ["öğle", "late"], ["dünkü", "late"], ["kapanış", "open"], ["bugünkü", "open"], ["tarihsiz", "open"], ["açılış", "done"],
  ]);
  assert.equal(work[1].detail, "Ayşe, son gün 22 Ara");
  assert.equal(work[2].detail, "4 maddenin 1 tanesi yapıldı");
  assert.equal(work[3].detail, "Barista, son gün bugün");
  assert.equal(work[4].detail, null);
  assert.deepEqual(work.map((w) => [w.progress, w.person]), [[0.25, null], [null, "Ayşe"], [0.25, null], [null, null], [null, null], [1, null]]);
});

test("yarının özeti", () => {
  const shift = (day: string, start: string, userId: string | null) => ({ userId, startTime: `${day}T${start}:00Z`, endTime: `${day}T23:00:00Z` }) as ShiftDto;
  assert.equal(tomorrowText([shift("2026-12-23", "08:00", "a")], "2026-12-23"), "vardiya yazılmadı");
  assert.equal(
    tomorrowText([shift("2026-12-24", "17:00", "a"), shift("2026-12-24", "07:30", "a"), shift("2026-12-24", "09:00", "b"), shift("2026-12-24", "12:00", null)], "2026-12-23"),
    "2 kişi, ilk vardiya 07:30, 1 vardiya açık",
  );
  assert.equal(tomorrowText([shift("2026-12-24", "09:00", null)], "2026-12-23"), "ilk vardiya 09:00, 1 vardiya açık");
  const draft = { ...shift("2026-12-24", "09:00", "a"), status: ShiftStatus.Draft };
  assert.equal(tomorrowText([draft], "2026-12-23"), "1 kişi, ilk vardiya 09:00, henüz yayınlanmadı");
  assert.equal(tomorrowText([draft, shift("2026-12-24", "10:00", "b")], "2026-12-23"), "2 kişi, ilk vardiya 09:00, 1 tanesi taslak");
});

test("izin türü numaraları sunucuyla aynı", () => {
  const source = readFileSync(new URL("../../src/Shift.Domain/Entities/TimeOffRequest.cs", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("enum TimeOffType"), source.indexOf("}", source.indexOf("enum TimeOffType")));
  const server = Object.fromEntries([...body.matchAll(/(\w+) = (\d)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(server, { AnnualPaid: TimeOffType.Annual, Unpaid: TimeOffType.Unpaid, Sick: TimeOffType.Sick, Excuse: TimeOffType.Excuse });
});

test("ücreti kapatılan yöneticinin menüsünde yalnız ücret sayfaları kaybolur", () => {
  const pages = (seesPay: boolean) => pagesOf(as("Manager", seesPay ? ALL_PERMISSIONS : ALL_PERMISSIONS & ~Permission.Pay));
  assert.deepEqual(pages(true).filter((h) => !pages(false).includes(h)), ["/payroll", "/avans"]);
  assert.ok(pages(false).includes("/reports"));
});

test("en kısa şifre: panel ve API aynı sayıyı ister", () => {
  const api = readFileSync(new URL("../../src/Shift.Application/Common/Services/PasswordRules.cs", import.meta.url), "utf8");
  assert.equal(Number(api.match(/MinLength = (\d+)/)?.[1]), MIN_PASSWORD);
});

test("Sayfada yalnız o isteğin anahtarını taşıyan betik çalışır", () => {
  const csp = contentSecurityPolicy("abc", false);
  const scripts = csp.split("; ").find((d) => d.startsWith("script-src"))!;
  assert.match(scripts, /'nonce-abc' 'strict-dynamic'/);
  assert.doesNotMatch(csp.replace(/style-src[^;]*/, ""), /unsafe|http:|\*/);
  // Önceden üretilen sayfanın betiklerinde anahtar olmaz, sayfa ölü kalırdı.
  assert.match(readFileSync("app/layout.tsx", "utf8"), /await connection\(\)/);
});

// Kayıt değiştiren her uç kaynağı denetlenir; yeni eklenen uç da bu kuraldan geçer.
test("Kayıt değiştiren bütün uçlar yalnız kendi sayfalarımızdan çağrılır", () => {
  const routes = readdirSync("app/api", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
  assert.ok(routes.length >= 11);
  for (const file of routes) {
    const source = readFileSync(`app/api/${file}`, "utf8");
    for (const [line] of source.matchAll(/^export .*\b(?:POST|PUT|PATCH|DELETE)\b.*$/gm)) assert.match(line, /= ownPagesOnly\(/, file);
  }
});

test("Başka siteden gelen istek tanınır", async () => {
  const { isForeign } = await import("@/lib/own-pages");
  const from = (h: Record<string, string>) => isForeign(new Headers({ host: "app.ornek.com", ...h }));
  assert.equal(from({ "sec-fetch-site": "same-origin" }), false);
  assert.equal(from({ "sec-fetch-site": "cross-site" }), true);
  assert.equal(from({ "sec-fetch-site": "same-site", origin: "https://ornek.com" }), true);
  assert.equal(from({ origin: "https://app.ornek.com" }), false);
  assert.equal(from({ origin: "https://kotu.com" }), true);
  assert.equal(from({ origin: "null" }), true);
  assert.equal(from({}), false);
});

test("geç çıkış: dakika saniyeyle oynamaz, bekleyen ve eklenmeyen süre kişiye yazılır", () => {
  const record = (patch = {}) => ({
    checkInPending: false, checkOutPending: false, checkOutTime: "2026-12-25T17:45:50Z", lateLeaveFrom: "2026-12-25T17:00:00Z" as string | null,
    lateLeaveApproved: null as boolean | null, lateLeaveNote: null as string | null, ...patch,
  });
  assert.equal(lateLeaveMinutes(record()), 45);
  assert.equal(againstShift("2026-12-25T17:45:50Z", "2026-12-25T17:00:00Z", true), "vardiya bitiminden 45 dk sonra");
  assert.equal(againstShift("2026-12-25T08:57:40Z", "2026-12-25T09:00:00Z", false), "vardiyasından 3 dk önce"); // ekranda 08:57 yazar
  assert.equal(isPendingClock(record()), true);
  assert.equal(lateLeaveText(record()), "Vardiyandan sonraki 45\u00a0dk yönetici onayı bekliyor");
  assert.equal(isPendingClock(record({ lateLeaveApproved: true })), false);
  assert.equal(lateLeaveText(record({ lateLeaveApproved: true })), null);
  assert.equal(lateLeaveText(record({ lateLeaveApproved: false, lateLeaveNote: "Arkadaşını bekledi" })), "Vardiyandan sonraki 45\u00a0dk ücretine eklenmedi: Arkadaşını bekledi");
  const onTime = record({ lateLeaveFrom: null }); // zamanında çıktı ya da kuraldan önceki kayıt
  assert.deepEqual([lateLeaveMinutes(onTime), isPendingClock(onTime), lateLeaveText(onTime)], [null, false, null]);
});

const payItem = (kind: number, amount: number, status = 1) => ({ kind, amount, status });

test("ödenecek: brüt + ek − avans − kesinti, kuruşu kuruşuna, yalnız geçerli kalemler", () => {
  const items = [payItem(2, 0.1), payItem(2, 0.2), payItem(0, 1500), payItem(1, 250.55), payItem(0, 900, 0), payItem(2, 900, 3)];
  assert.equal(payable(10000, items), 8249.75);
  assert.equal(payable(0, [payItem(0, 100)]), -100);
  assert.equal(payable(null, items), null); // ücret girilmemiş
  assert.deepEqual(itemsNet(items), { plus: 0.3, minus: 1750.55 });
});

test("taksit: artan kuruş ilk taksite, sunucuyla aynı", () => {
  assert.deepEqual(splitParts(1000, 3), [333.34, 333.33, 333.33]);
  assert.deepEqual(splitParts(0.02, 3), []);
  assert.equal(partsPreview(1500, "2026-12", 3), "Aralık ₺500, Ocak 2027 ₺500, Şubat 2027 ₺500");
});

test("tutar: binlik noktası ondalık sanılmaz", () => {
  assert.deepEqual(["1500", "1.500", "1.500,50", "1500.5", "1500,5", "₺ 2.000"].map(parseMoney), [1500, 1500, 1500.5, 1500.5, 1500.5, 2000]);
  assert.deepEqual(["", "0", "-5", "1,2,3", "1000001", "beş"].map(parseMoney), [null, null, null, null, null, null]);
});

test("pusula: satırların toplamı brütü tutar, ücret yoksa yalnız saat yazar", () => {
  const hours = { normalHours: 160, overtimeHours: 4, rate: 150, multiplier: 1.5 };
  const lines = slipLines(hours, grossParts(hours, { night: 120.5, weekend: 0 }, 25020.5));
  assert.deepEqual(lines.map((l) => l.label), ["Normal çalışma", "Fazla mesai", "Gece"]);
  assert.equal(lines.reduce((sum, l) => sum + l.amount!, 0), 25020.5);
  assert.deepEqual(slipLines(hours, null).map((l) => [l.detail, l.amount]), [["160 sa", null], ["4 sa", null]]);
});

const cell = (date: string, over = {}) => ({ date, minutes: 0, breakMinutes: 0, firstIn: null, lastOut: null, leave: null, flag: 0 as const, hours: 0, away: false, ...over });
const context = { holiday: 0 as const, today: "2026-12-20", restDay: 0, startDate: "2026-12-03", endDate: "2026-12-18" };
const worked = { firstIn: "2026-12-06T09:00:00Z", lastOut: "2026-12-06T17:30:00Z", minutes: 480, breakMinutes: 30, hours: 8 };

test("bordro dökümü: günün açıklaması", () => {
  const note = (date: string, over = {}, extra = {}) => dayNote(cell(date, over), { ...context, ...extra });
  assert.equal(note("2026-12-06"), "Hafta tatili"); // pazar, kayıt yok
  assert.equal(note("2026-12-06", worked), ""); // hafta tatilinde çalışmış
  assert.equal(note("2026-12-06", { leave: 2 }), "Rapor");
  assert.equal(note("2026-12-07", { flag: 3 }), "Gelmedi");
  assert.equal(note("2026-12-07", { firstIn: "x", flag: 1 }, { holiday: 1 }), "Yarım gün resmî tatil, Çıkış girilmemiş");
  assert.equal(note("2026-12-07", {}, { holiday: 2 }), "Resmî tatil");
  assert.equal(note("2026-12-27"), ""); // gelecek
  assert.equal(note("2026-12-07"), "Kayıt yok"); // "çalışmadı" denmez: kayıt tutulmamış olabilir
  assert.equal(note("2026-12-01", {}, { holiday: 2 }), ""); // işe girmeden önce
  assert.equal(note("2026-12-20"), ""); // ayrıldıktan sonra
});

test("bordro dökümü: satır toplamı ve uyuşmazlık", () => {
  const person = { weeklyRestDay: 0, employmentStartDate: null, employmentEndDate: null, cells: [cell("2026-12-06", worked), cell("2026-12-27", { hours: 5 })] };
  const days = dayRows({ days: [] }, person as never, "2026-12-20");
  assert.deepEqual(days.rows.map((r) => [r.label, r.in, r.out, r.hours]), [["6 Aralık Pazar", "09:00", "17:30", 8], ["27 Aralık Pazar", "", "", 0]]);
  assert.deepEqual([days.hours, days.breakMinutes], [8, 30]);
  assert.deepEqual([daysDiffer(8, 8.01), daysDiffer(8, 8.02)], [false, true]);
});

test("bordro satırı: açık ayda canlı hesap ve kalemler, kapanan ayda donmuş kayıt", () => {
  const figures = { totalHours: 10, normalHours: 10, overtimeHours: 0, appliedHourlyRate: 100, overtimeMultiplier: 1.5, nightPremium: null, weekendPremium: null, holidayPremium: null, grossAmount: 1000 };
  const item = { userId: "a", kind: 2, amount: 50, status: 1, month: "2026-12-01" };
  const input = {
    staff: [{ id: "a", fullName: "Ayşe", erasedAt: null }, { id: "b", fullName: "Can", erasedAt: null }],
    records: [], summaries: [{ userId: "a", ...figures }], summaryMonth: "2026-12", month: "2026-12",
    payData: { items: [item, { ...item, status: 3 }, { ...item, month: "2026-11-01" }], paidLeaves: [] },
  };
  const [a, b] = payrollRows(input as never);
  assert.deepEqual([a.due, a.items.length, hasSlip(a), hasSlip(b)], [1050, 1, true, false]);
  assert.deepEqual(slipOf(a).lines.map((l) => [l.hours, l.rate, l.amount]), [[10, 100, 1000]]);
  const record = { userId: "a", periodStart: "2026-12-01", isLocked: true, ...figures, grossAmount: 900, payable: 870, bonus: 0, advance: 30, deduction: 0 };
  const [locked] = payrollRows({ ...input, records: [record] } as never);
  assert.deepEqual([locked.due, locked.net.minus, slipOf(locked).locked, slipOf(locked).gross], [870, 30, true, 900]);
});

test("izin metinleri: gün eki, kıdem ve karar satırı", () => {
  assert.deepEqual(["2026-12-01", "2027-03-12", "2027-09-03", "2027-05-19"].map(onDay), ["1 Aralık'ta", "12 Mart'ta", "3 Eylül'de", "19 Mayıs'ta"]);
  assert.equal(serviceText("2024-08-15", "2026-12-27"), "2 yıl 4 aydır burada");
  assert.equal(serviceText("2026-12-10", "2026-12-27"), "Bu ay başladı");
  const preview = { days: 6, remaining: 14, remainingAfter: 8, sameDays: [{ fullName: "Selin Kaya", startDate: "", endDate: "" }], shiftCount: 2 };
  assert.deepEqual(leaveDecision(preview), { text: "6 gün düşer, 8 günü kalır. Aynı günlerde Selin izinli, 2 vardiyası yayında.", short: false });
  assert.deepEqual(leaveDecision({ ...preview, remainingAfter: -3, sameDays: null, shiftCount: null }), { text: "6 gün düşer, 3 günü eksik kalır.", short: true });
});

test("cetvel hücresi: saat, izin harfi, eksik ve gelmedi; boş gün boş", () => {
  const cell = (minutes: number, leave: TimeOffType | null = null, flag: 0 | 1 | 2 | 3 = 0) =>
    cellMark({ date: "", minutes, breakMinutes: 0, firstIn: null, lastOut: null, leave, flag, hours: minutes / 60, away: false }).text;
  assert.deepEqual([cell(510), cell(0, TimeOffType.Sick), cell(0, null, 1), cell(0, null, 3), cell(0)], ["8,50", "R", "?", "D", ""]);
});

test("cetvel hücresi: onay bekleyen saat yıldızlı, saati yoksa soru işareti", () => {
  const cell = (minutes: number) => cellMark({ date: "", minutes, breakMinutes: 0, firstIn: null, lastOut: null, leave: null, flag: 2, hours: minutes / 60, away: false }).text;
  assert.deepEqual([cell(510), cell(0)], ["8,50*", "?"]);
});

test("sayılan süre dökümü: adımlar sunucudan, satırların toplamı sayılan süredir", () => {
  // 15:02–00:08: 546 dk; geç çıkış −38, yuvarlama +2, mola −60 = 450.
  const clock = {
    workedMinutes: 546, lateLeaveApproved: null as boolean | null,
    steps: [{ kind: PaidStepKind.LateLeave, minutes: -38 }, { kind: PaidStepKind.Rounding, minutes: 2 }, { kind: PaidStepKind.Break, minutes: -60 }] as { kind: PaidStepKind; minutes: number }[],
  };
  const lines = (patch: Partial<typeof clock>) => hoursBreakdown({ ...clock, ...patch })?.map((l) => [l.label, l.minutes]);
  assert.deepEqual(lines({}), [["Giriş ile çıkış arası", 546], ["Geç çıkış, onay bekliyor", -38], ["Yuvarlama", 2], ["Mola", -60]]);
  assert.equal(hoursBreakdown(clock)?.reduce((n, l) => n + l.minutes, 0), 450);
  assert.equal(lines({ lateLeaveApproved: false })?.[1][0], "Geç çıkış, onaylanmadı");
  // Ham ve sayılan süre eşit olsa da birbirini götüren adımlar görünür.
  assert.deepEqual(lines({ steps: [{ kind: PaidStepKind.LateIn, minutes: 4 }, { kind: PaidStepKind.AutoBreak, minutes: -4 }] })?.slice(1),
    [["Geç giriş, kesilmedi", 4], ["Otomatik mola", -4]]);
  assert.equal(lines({ steps: [] }), undefined);
  assert.equal(lines({ workedMinutes: null as unknown as number }), undefined);
});

test("cetvel: kapalı izin İ yazar, açıklama yalnız görünen kodları anlatır", () => {
  const cell = { date: "", minutes: 0, breakMinutes: 0, firstIn: null, lastOut: null, leave: null, flag: 0 as const, hours: 0, away: true };
  assert.deepEqual(cellMark(cell), { text: "İ", kind: "leave" });
  const sheet = (seesLeaveType: boolean, seesSick: boolean, away: boolean) =>
    legendText({ seesLeaveType, seesSick, people: [{ cells: [{ ...cell, away }] }] } as never);
  const all = sheet(true, true, false);
  assert.ok(["Yİ:", "Üİ:", "R:", "M:", "D:"].every((c) => all.includes(c)) && !all.includes("İ: izinli"));
  const closed = sheet(false, false, true);
  assert.ok(["Yİ:", "Üİ:", "R:", "M:"].every((c) => !closed.includes(c)) && closed.includes("İ: izinli"));
  assert.ok(!sheet(true, false, false).includes("R:"));
});

test("cetvel inceleme listesi: kayıtlar birleşir, türler kaybolmaz, önem sırasıyla dizilir", () => {
  const row = (flag: number, patch = {}) => ({ userId: "a", fullName: "Ada", date: "2026-12-05", flag, checkIn: "1", checkOut: null, branchId: "b", ...patch });
  const rows = openRows([
    row(TimesheetFlag.Disputed), row(TimesheetFlag.Pending), row(TimesheetFlag.MissingOut),
    row(TimesheetFlag.MissedShift), row(TimesheetFlag.MissedShift, { checkIn: "2" }), row(TimesheetFlag.LeaveClash),
    row(TimesheetFlag.Disputed, { userId: "c", date: null }),
  ] as never);
  assert.deepEqual(rows.map((r) => [r.userId, r.flag]), [["a", 1], ["a", 4], ["c", 4], ["a", 6], ["a", 6], ["a", 5]]);
});

test("pilot: kapalı izinler gösterilmez ve kopyalanmaz", () => {
  const manager = ROLE_PERMISSIONS[RoleType.Manager]!;
  assert.equal(openPermissions(manager, false), manager);
  assert.equal(openPermissions(manager, true) & (Permission.Pay | Permission.Tips | Permission.Documents), 0);
  assert.equal(openPermissions(manager, true) & Permission.Reports, Permission.Reports);
});

test("menü: para sayfası görünmüyorsa Finans grubunun adı Ay sonu olur", () => {
  const labels = (permissions: number) => navFor(as("Owner", permissions)).map((g) => g.label);
  assert.ok(labels(ALL_PERMISSIONS).includes("Finans"));
  const pilot = labels(openPermissions(ALL_PERMISSIONS, true));
  assert.ok(pilot.includes("Ay sonu") && !pilot.includes("Finans"));
});

test("kart kodu: yazım ve arama", () => {
  assert.equal(cardCodeText("TST347"), "TST-347");
  assert.equal(cardCodeText("TST34"), "TST34");
  assert.ok(matchesCardCode("tst-347", "TST347", null));
  assert.ok(matchesCardCode("IŞIK", "TST347", "Işık Kafe"));
  assert.ok(matchesCardCode("ist", "IST347", null));
  assert.ok(matchesCardCode("ışık", "TST347", null, "Işık Market'e verildi"));
  assert.ok(!matchesCardCode("-", "TST347", "Örnek Kafe"));
});

const rest = (o: Partial<ClockBreakDto> = {}): ClockBreakDto => ({
  id: "b", requestedAt: null, startTime: "2026-12-27T13:05:00", endTime: null, startMethod: "Manual", endMethod: null,
  endPending: false, waiting: false, requestNote: null, rejected: false, rejectNote: null, corrected: false, correctionNote: null,
  typeId: "t", typeName: "Kısa mola", plannedMinutes: 15, deduction: 0, deductedMinutes: 0, ...o,
});
const shift = (o: Partial<TimeClockDto> = {}) => ({
  id: "c", userId: "u", userFullName: "Deniz", checkInTime: "2026-12-27T09:00:00", checkOutTime: null, method: "QR", checkOutMethod: null,
  checkInPending: false, checkOutPending: false, lateLeaveFrom: null, lateLeaveApproved: null, rejected: false, breaks: [], ...o,
}) as unknown as TimeClockDto;
const ask = rest({ startTime: null, waiting: true, requestedAt: "2026-12-27T13:05:00" });

test("mola: durum ve düğmeler", () => {
  assert.equal(clockState(null), "out");
  assert.equal(clockState(shift()), "in");
  assert.equal(clockState(shift({ breaks: [ask] })), "asking");
  assert.equal(clockState(shift({ breaks: [rest()] })), "break");
  assert.equal(clockState(shift({ breaks: [rest({ endTime: "2026-12-27T13:35:00" })] })), "in");
  assert.equal(clockState(shift({ breaks: [rest({ startTime: null, rejected: true })] })), "in");
  assert.deepEqual(buttonsFor("in", true), ["breakStart", "out"]);
  assert.deepEqual(buttonsFor("in", false), ["out"]);
  assert.deepEqual(buttonsFor("asking", true), ["cancel", "out"]);
  assert.deepEqual(buttonsFor("break", false), ["breakEnd", "out"]); // kapatılsa da dönüş kalır
  assert.equal(qrLabel("in", false, true), "QR okutup çıkış yap");
  assert.equal(qrLabel("in", true, true), "QR okut");
  assert.equal(qrLabel("break", true, true), "QR okutup moladan dön");
  assert.match(approvalNote(buttonsFor("in", true), true, true)!, /^Molan.*Çıkışta/);
  assert.equal(approvalNote(buttonsFor("in", true), true, false), "Çıkışta bastığın saat yazılır, yöneticin onaylar."); // müdürün molası hemen başlar
  assert.doesNotMatch(approvalNote(buttonsFor("break", true), true, true)!, /Molan,/);
  assert.equal(approvalNote(buttonsFor("in", true), false, false), null);
});

test("mola: satır, saat eki ve son ret", () => {
  assert.equal(breakLine(rest({ endTime: "2026-12-27T13:20:00" })), "Kısa mola 13:05–13:20, 15 dk, düşülmedi");
  assert.equal(breakLine(rest({ endTime: "2026-12-27T13:35:00", deductedMinutes: 15 })), "Kısa mola 13:05–13:35, 30 dk, 15 dk düşüldü");
  assert.equal(breakLine(rest()), "Kısa mola 13:05, sürüyor");
  // Kişi içerideyken kesinti henüz hesaplanmadı: "düşülmedi" denmez.
  assert.match(breakLine(rest({ endTime: "2026-12-27T13:30:00", deduction: 1 }), true), /25 dk, 25 dk düşecek$/);
  assert.match(breakLine(rest({ endTime: "2026-12-27T13:30:00", deduction: 2 }), true), /10 dk düşecek$/);
  assert.match(breakLine(rest({ endTime: "2026-12-27T13:30:00" }), true), /düşülmeyecek$/);
  assert.deepEqual(["13:05", "13:06", "13:40", "13:00", "09:00"].map((t) => atTime(`2026-12-27T${t}:00`)), ["13:05'te", "13:06'da", "13:40'ta", "13:00'te", "09:00'da"]);
  const no = rest({ startTime: null, rejected: true, requestedAt: "2026-12-27T12:00:00" });
  assert.equal(lastRejected([shift({ breaks: [no] })], "2026-12-27"), no);
  assert.equal(lastRejected([shift({ breaks: [no, ask] })], "2026-12-27"), null); // sonraki istekte kalkar
  assert.equal(lastRejected([shift({ breaks: [no] })], "2026-12-28"), null);
  // Sonraki istekten vazgeçildi: istek silinir, eski ret geri gelmez; yeni bir ret yine görünür.
  const records = [shift({ breaks: [no] })];
  assert.equal(lastRejected(records, "2026-12-27", rejectedIds(records)), null);
  const again = rest({ id: "n", startTime: null, rejected: true, requestedAt: "2026-12-27T13:05:00", rejectNote: "yoğunuz" });
  assert.equal(lastRejected([shift({ breaks: [no, again] })], "2026-12-27", rejectedIds(records)), again);
  assert.equal(rejectedText(again), "13:05'teki isteğin onaylanmadı: yoğunuz");
  assert.equal(rejectedText(no), "12:00'deki isteğin onaylanmadı.");
  assert.deepEqual(["Süre doldu. Kodu yeniden okut.", "Zaten moladasın.", null].map(isExpiredScan), [true, false, false]);
});

test("mola: karar bekleyenlerin sırası ve toplu onay", () => {
  const done = rest({ id: "1", startTime: "2026-12-27T10:00:00", endTime: "2026-12-27T10:15:00" });
  const back = rest({ id: "2", endTime: "2026-12-27T13:35:00", endPending: true });
  const out = "2026-12-27T17:00:00";
  const forgot = rest({ id: "3", endTime: out, endPending: true });
  const items = pendingItems([
    shift({ id: "a", userId: "a", breaks: [back] }),
    shift({ id: "b", userId: "b", breaks: [done, ask] }),
    shift({ id: "c", userId: "c", checkOutTime: out, checkOutPending: true, breaks: [forgot] }), // tek satır
    shift({ id: "d", userId: "d", checkOutTime: out, breaks: [forgot] }), // QR ile çıkmış
    shift({ id: "e", userId: "e", checkInPending: true }),
    shift({ id: "f", userId: "f", checkOutTime: out, lateLeaveFrom: "2026-12-27T16:00:00" }),
  ]);
  assert.deepEqual(items.map((i) => `${i.clock.id}:${i.kind}`), ["b:ask", "a:back", "c:clock", "d:back", "e:clock", "f:clock"]);
  const first = items[0];
  assert.ok(first.kind === "ask" && first.nth === 2 && first.total === 15);
  assert.deepEqual(items.filter(bulkApprovable).map((i) => i.clock.id), ["a", "e"]);
});

test("mola geri sayımı: kalan, dolunca geçen, saat biçimi", () => {
  const at = (time: string) => Date.parse(`2026-12-27T${time}Z`);
  const clock = (time: string) => breakClock("2026-12-27T13:05:00", 15, at(time));
  assert.deepEqual(clock("13:05:00"), { over: false, seconds: 900, done: 0, last: false });
  assert.equal(clock("13:19:00").last, true);
  assert.deepEqual(clock("13:20:00"), { over: true, seconds: 0, done: 1, last: false });
  assert.equal(clock("13:23:10").seconds, 190);
  assert.equal(clock("13:04:00").seconds, 900); // saat farkı eksiye düşürse de süreden fazlası yazmaz
  assert.deepEqual([872, 59, 3872].map(countdownText), ["14:32", "00:59", "1:04:32"]);
  assert.equal(breakEndIso("2026-12-27T23:50:00.1234567", 15), "2026-12-28T00:05:00");
  assert.deepEqual([30, 190].map(overText), ["Süren doldu", "Süren doldu, 3 dk geçti"]);
});

test("mola türü: kalan süre, aşım ve kesinti yazıları", () => {
  const running = rest();
  assert.deepEqual(["13:08", "13:20", "13:23"].map((t) => restingText(running, `2026-12-27T${t}`)), ["Molada, 12 dk kaldı", "Molada, süresi doldu", "Molada, 3 dk geçti"]);
  assert.equal(tookText(rest({ endTime: "2026-12-27T13:30:00" })), "15 dk'lık mola 25 dk sürdü");
  assert.equal(tookText(rest({ endTime: "2026-12-27T13:15:00" })), "10 dk sürdü");
  assert.deepEqual(([0, 1, 2] as const).map(deductionHint), ["Çalışma saatinden düşmez", "Çalışma saatinden düşer", "Süreyi aşarsan aşan kısım düşer"]);
});

test("günü kapat: iş günü 06:00'da döner, gün aralığı son yedi gün ve bugün", () => {
  assert.equal(businessDay("2026-12-28T05:59"), "2026-12-27");
  assert.equal(businessDay("2026-12-28T06:00"), "2026-12-28");
  assert.equal(pickDay("2026-12-21", "2026-12-28"), "2026-12-21");
  for (const bad of [undefined, "dün", "2026-12-20", "2026-12-29"]) assert.equal(pickDay(bad, "2026-12-28"), "2026-12-28");
});

test("günü kapat: durum cümlesi, saat eki ve ertesi günün çizelgesi", () => {
  const tomorrow = { key: "tomorrow" as const, count: 0, ok: false, rows: [] };
  assert.equal(statusText(4, [], true), "4 iş açık");
  assert.equal(statusText(0, [tomorrow], true), "Açık iş yok, çizelgeye bir bak");
  assert.equal(statusText(0, [{ ...tomorrow, ok: true }], true), "Her şey tamam, günü kapatabilirsin");
  assert.deepEqual(["23:40", "23:00", "00:00", "18:05", "22:30", "21:10"].map(atClock), ["23:40'ta", "23:00'te", "00:00'da", "18:05'te", "22:30'da", "21:10'da"]);
  assert.deepEqual(tomorrowLines(tomorrow), ["Vardiya yazılmamış"]);
  assert.deepEqual(tomorrowLines({ ...tomorrow, draftCount: 2, people: 3, firstStart: "08:00" }), ["2 taslak yayınlanmadı", "3 kişi, ilk giriş 08:00"]);
});

test("favori: başlık Türkçe harflerle eşleşir, son gün seçime göre", () => {
  const list = [{ title: "Işıkları kontrol et" }];
  assert.ok(findFavorite(list, " IŞIKLARI KONTROL ET "));
  assert.equal(findFavorite(list, "isikları kontrol et"), undefined);
  assert.deepEqual((["today", "tomorrow", "none"] as const).map((c) => dueFor(c, "2026-12-31")), ["2026-12-31", "2027-01-01", null]);
});

test("bordro dosyası: çözülecek kişiler, dışarıda bırakılan sayılmaz", () => {
  const person = (userId: string, over: object = {}) => ({ userId, name: userId, position: null, code: null, workedDays: 0, active: true, endDate: null, suggestedEndDate: null, basis: 1, blankDays: 0, issues: [], uncertain: false, ...over });
  const people = [person("a"), person("b", { uncertain: true, issues: ["x"] }), person("c", { basis: 0, blankDays: 3, issues: ["y"] }), person("d", { issues: ["z"] })];
  const all = peopleProblems(people, []);
  assert.deepEqual([all.uncertain, all.basis, all.other].map((l) => l.map((p) => p.userId)), [["b"], ["c"], ["d"]]);
  assert.equal(all.ready, false);
  assert.equal(peopleProblems(people, ["b", "c", "d"]).ready, true);
});

test("bordro dosyası: gün sütunları toplanır, eksik seçim tek cümleyle söylenir", () => {
  const columns = ["name", "day:1", "day:2", "day:3", "workedDays"].map((field, index) => ({ index, letter: "ABCDE"[index], header: null, sample: null, suggestion: { field, sure: index !== 3 } }));
  const picks = initialPicks(columns);
  assert.deepEqual(columnRows(columns, picks).map((g) => g.length), [1, 2, 1, 1]);
  const codes = Object.fromEntries(DAY_CODES.map(([key]) => [key, "N"]));
  assert.equal(mappingProblem(picks, codes), null);
  assert.match(mappingProblem(picks, {})!, /harf/);
  assert.match(mappingProblem({ 0: { field: "workedDays", check: false } }, {})!, /ad soyad/);
  assert.match(mappingProblem({ 0: { field: "name", check: false }, 1: { field: "name", check: false } }, {})!, /iki sütunda/);
  assert.equal(filledName("Puantaj Şubat.2026.xlsx"), "Puantaj Şubat.2026-dolu.xlsx");
  assert.equal(previousMonth("2027-01-05"), "2026-12");
});

test("bordro dosyası: aynı adlılar ayrılır, ay eki yıla göre, para alanı iki sütuna yazılabilir", () => {
  assert.equal(personLabel({ name: "Gül Şimşek", position: "Kasa", code: "106", workedDays: 26 }), "Gül Şimşek, Kasa, no 106, 26 gün");
  assert.equal(personLabel({ name: "Gül Şimşek", position: null, code: null, workedDays: 0 }), "Gül Şimşek, 0 gün");
  assert.deepEqual(["Kasım 2026", "Ocak 2027", "Mart 2030"].map(pickedMonth), ["Kasım 2026'yı", "Ocak 2027'yi", "Mart 2030'u"]);
  const twice = { 0: { field: "name", check: false }, 1: { field: "actualDays", check: false }, 2: { field: "actualDays", check: false } };
  assert.equal(mappingProblem(twice, {}), null);
});

// ── Hesabı açılmamış kişiler ──

const uye = (id: string, extra: Partial<StaffDto> = {}) =>
  ({ id, fullName: id, email: null, isActive: false, inviteAccepted: false, erasedAt: null, ...extra }) as StaffDto;

test("hesabı açılmamış: pasif, daveti kabul etmemiş ve silinmemiş kişi", () => {
  const durum = [uye("a"), uye("b", { email: "b@ornek.com" }), uye("c", { isActive: true, inviteAccepted: true }), uye("d", { inviteAccepted: true }), uye("e", { erasedAt: "2026-12-30T00:00:00Z" })];
  assert.deepEqual(durum.map(isPending), [true, true, false, false, false]);
});

test("personel listesi: e-posta isteğe bağlı; iki boş e-posta ve aynı ad sorun değil", () => {
  const rows = [{ fullName: "Can Er", email: "", position: "" }, { fullName: "Can Er", email: " ", position: "" }, { fullName: "", email: "", position: "Kasiyer" }];
  assert.deepEqual(rows.map((r) => rowProblem(r, rows, ["ayse@ornek.com"])), [null, null, "Ad soyad eksik."]);
  assert.deepEqual(parseStaffList("Can Er, Kasiyer", ["Kasiyer"]), [{ fullName: "Can Er", email: "", position: "Kasiyer" }]);
});

test("toplu ekleme haberi: davet giden ve davetsiz eklenen ayrı sayılır", () => {
  assert.equal(listResult(3, 2, []), "5 kişi eklendi, 3 kişiye davet gitti. Göremeyen spam klasörüne de baksın.");
  assert.equal(listResult(0, 2, []), "2 kişi eklendi. E-posta yazılmadığı için davet gitmedi.");
  assert.equal(listResult(1, 0, ["Ali"]), "2 kişi eklendi, 1 kişiye davet gitti. Ali için davet e-postası gitmedi. Kişiye tıklayıp yeniden gönder.");
});

test("yayın haberi: hesabı olmayanlardan en çok üç ad, kalanı sayıyla", () => {
  const staff = [uye("Ece"), uye("Ayşe"), uye("Can", { email: "can@ornek.com" }), uye("Zeki"), uye("Veli"), uye("Açık", { isActive: true, inviteAccepted: true })];
  const vardiyalar = (...ids: (string | null)[]) => ids.map((userId) => ({ userId }) as ShiftDto);
  assert.equal(unreachedNote(vardiyalar("Açık", null), staff), null);
  assert.equal(unreachedNote(vardiyalar("Can", "Ayşe", "Ayşe", "Açık"), staff), "Hesabı olmayanlara sen haber ver: Ayşe, Can.");
  assert.equal(unreachedNote(vardiyalar("Zeki", "Veli", "Ece", "Can", "Ayşe"), staff), "Hesabı olmayanlara sen haber ver: Ayşe, Can, Ece ve 2 kişi.");
});

test("sık saatler: seçili görev önce, azsa öbür görevlerden tamamlanır", () => {
  const t = (positionId: string, start: string, end: string, count: number) => ({ positionId, start, end, count });
  const week = [{ positionId: "bar", startTime: "2027-01-04T12:00:00Z", endTime: "2027-01-04T20:00:00Z" }];
  const history = [t("bar", "09:00", "17:00", 3), t("bar", "12:00", "20:00", 1), t("bar", "07:00", "15:00", 1), t("salon", "09:00", "17:00", 9), t("salon", "16:00", "00:00", 1), t("mutfak", "16:00", "00:00", 1)];
  assert.deepEqual(commonTimes(history, week, "bar"), [
    { start: "09:00", end: "17:00" },
    { start: "12:00", end: "20:00" }, // geçmişte 1 + bu hafta 1
    { start: "16:00", end: "00:00" }, // öbür görevlerin toplamı 2
  ]);
  assert.deepEqual(commonTimes([t("bar", "09:00", "17:00", 1)], [], "bar"), []);
});

test("yeni vardiya uyarıları günleriyle yazılır", () => {
  const notes = newShiftDayNotes({
    userId: "u",
    days: ["2027-01-06", "2027-01-07"],
    start: "09:00",
    end: "17:00",
    shifts: [{ userId: "u", startTime: "2027-01-06T12:00:00Z", endTime: "2027-01-06T18:00:00Z" }],
    availabilities: [],
    timeOff: [{ userId: "u", status: TimeOffStatus.Approved, startDate: "2027-01-06", endDate: "2027-01-07" } as TimeOffRequestDto],
  });
  assert.deepEqual(notes, ["Çarşamba 12:00–18:00 vardiyası var, o gün atlanır.", "Perşembe izinli."]);
});

// ── Yayın öncesi kontrol (publish-check) ──
const pcDay = "2027-01-05";
const pcShift = (id: string, userId: string | null, status: ShiftStatus, day = pcDay, positionName = "Barista") =>
  ({ id, branchId: "b", userId, userFullName: null, positionId: "p", positionName, positionColor: null,
     startTime: `${day}T06:00:00Z`, endTime: `${day}T14:00:00Z`, status, notes: null }) as ShiftDto;
const pcStaff = (id: string, fullName: string, isActive = true) =>
  ({ id, fullName, isActive, positionId: null, positionName: null }) as StaffDto;
const pcIssue = (over: Partial<ScheduleIssueDto>) =>
  ({ userId: "u", userFullName: "Kişi", rule: 1, period: pcDay, value: 50, message: "Sınır aşılıyor",
     isLimit: true, needsReason: true, blocksPublish: true, reason: null, reasonBy: null, shiftIds: [], ...over }) as ScheduleIssueDto;
const pcRun = (over: Partial<Parameters<typeof publishCheck>[0]> = {}) =>
  publishCheck({ shifts: [], staff: [], issues: [], skills: [], documents: [], availabilities: [], timeOff: [], today: pcDay, ...over });
const pcTitled = (result: ReturnType<typeof publishCheck>, title: string) =>
  (result.checks.find((c) => c.title === title)?.lines ?? []).flatMap((l) => [l.text, ...(l.more ?? [])]);

test("yayın kontrolü: boş taslak 'Kimse yazılmamış' altında", () => {
  const result = pcRun({ shifts: [pcShift("d1", null, ShiftStatus.Draft)] });
  assert.equal(result.drafts.length, 1);
  const lines = pcTitled(result, "Kimse yazılmamış");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /, Barista$/);
});

test("yayın kontrolü: izinli kişinin taslağı 'İzinli ya da müsait değil' altında, yayındaki vardiyası değil", () => {
  const result = pcRun({
    shifts: [pcShift("d1", "a", ShiftStatus.Draft), pcShift("p1", "a", ShiftStatus.Published)],
    staff: [pcStaff("a", "Ayşe")],
    timeOff: [{ id: "t1", userId: "a", userFullName: "Ayşe", startDate: pcDay, endDate: pcDay, type: 0, status: 1,
      reason: null, decisionNote: null, decidedByUserId: null, decidedByUserFullName: null } as TimeOffRequestDto],
  });
  const lines = pcTitled(result, "İzinli ya da müsait değil");
  assert.equal(lines.length, 1, "yalnız taslak satırı sayılmalı");
  assert.match(lines[0], /^Ayşe, .*: o gün izinli$/);
});

test("yayın kontrolü: gerekçesiz kanun uyarısı blocking'de; gerekçeli sınır 'Kanun sınırı'nda; fazla mesai hiçbirinde yok", () => {
  const blockingIssue = pcIssue({ userId: "c", userFullName: "Can", message: "Haftalık sınır aşılıyor" });
  const reasonedLimit = pcIssue({ userId: "e", userFullName: "Ece", message: "Günlük sınır aşılıyor", reason: "Yazılı onay alındı" });
  const overtimeInfo = pcIssue({ userId: "b", userFullName: "Bora", message: "Fazla mesai: 2 saat", isLimit: false, needsReason: false, blocksPublish: false });
  const result = pcRun({ issues: [blockingIssue, reasonedLimit, overtimeInfo] });

  assert.deepEqual(result.blocking.map((i) => i.userFullName), ["Can"]);
  assert.deepEqual(pcTitled(result, "Kanun sınırı aşılıyor"), ["Ece: Günlük sınır aşılıyor"]);
  const everything = result.checks.flatMap((c) => c.lines.map((l) => l.text)).join("\n");
  assert.doesNotMatch(everything, /Haftalık sınır|Fazla mesai/);
});

test("yayın kontrolü: 'hazır' kişi başı bir kez, alfabetik; pasif kişi 'hazır değil'de; yalnız yayında vardiyası olan hiçbirinde yok", () => {
  const result = pcRun({
    staff: [pcStaff("z", "Zeynep"), pcStaff("a", "Ayşe"), pcStaff("c", "Can"), pcStaff("k", "Zeki", false), pcStaff("e", "Ece")],
    shifts: [
      pcShift("d1", "a", ShiftStatus.Draft, "2027-01-05"),
      pcShift("d2", "a", ShiftStatus.Draft, "2027-01-06"),
      pcShift("d3", "z", ShiftStatus.Draft),
      pcShift("d4", "k", ShiftStatus.Draft),
      pcShift("d5", "c", ShiftStatus.Draft),
      pcShift("p1", "e", ShiftStatus.Published),
    ],
  });
  assert.deepEqual(result.reached, ["Ayşe", "Can", "Zeynep"]);
  assert.deepEqual(result.unreached, ["Zeki"]);
  const everywhere = [...result.reached, ...result.unreached, ...result.checks.flatMap((c) => c.lines.map((l) => l.text))].join("\n");
  assert.doesNotMatch(everywhere, /Ece/);
});

test("yayın kontrolü: aynı kişinin sınır uyarıları tek adın altında", () => {
  const limit = (userId: string, name: string, message: string) => pcIssue({ userId, userFullName: name, message, blocksPublish: false, needsReason: false });
  const lines = pcRun({ issues: [limit("a", "Ayşe", "Bir"), limit("b", "Bora", "Tek"), limit("a", "Ayşe", "İki")] }).checks[0].lines;
  assert.deepEqual(lines, [{ text: "Ayşe", more: ["Bir", "İki"] }, { text: "Bora: Tek" }]);
});

test("yayın kontrolü: aynı adlı iki kişi iki sayılır ve göreviyle ayrılır; geçmiş gün ayrıca sayılır", () => {
  const result = pcRun({
    today: "2027-01-06",
    staff: [pcStaff("a", "Can Demir"), pcStaff("b", "Can Demir")],
    shifts: [pcShift("d1", "a", ShiftStatus.Draft, "2027-01-05", "Kasa"), pcShift("d2", "b", ShiftStatus.Draft, "2027-01-06", "Servis")],
  });
  assert.deepEqual(result.reached, ["Can Demir (Kasa)", "Can Demir (Servis)"]);
  assert.equal(result.pastCount, 1);
});

test("yayın kontrolü: temiz planda checks ve blocking boş", () => {
  const result = pcRun({
    staff: [pcStaff("a", "Ayşe"), pcStaff("c", "Can")],
    shifts: [pcShift("p1", "a", ShiftStatus.Published), pcShift("p2", "c", ShiftStatus.Published)],
  });
  assert.equal(result.drafts.length, 0);
  assert.deepEqual(result.checks, []);
  assert.deepEqual(result.blocking, []);
  assert.deepEqual(result.reached, []);
  assert.deepEqual(result.unreached, []);
});

const dayShift = (userId: string | null, start: string, end: string, day = "2026-12-30", endDay = day) =>
  ({ id: `${userId}-${start}`, branchId: "a", userId, userFullName: userId, positionId: "p", positionName: "Barista", positionColor: null, startTime: `${day}T${start}:00Z`, endTime: `${endDay}T${end}:00Z`, status: 1, notes: null }) as Parameters<typeof coworkers>[1];

test("vardiya sayfası: aynı anda çalışanlar, en çok birlikte olunan üstte", () => {
  const mine = dayShift("ben", "10:00", "18:00");
  const team = [mine, dayShift("Ali", "17:00", "22:00"), dayShift("Ece", "09:00", "20:00"), dayShift("Can", "18:00", "23:00"), dayShift(null, "10:00", "18:00"),
    dayShift("Zoe", "08:00", "11:00"), dayShift("Zoe", "15:00", "19:00")];
  assert.deepEqual(coworkers(team, mine).map((c) => [c.name, c.shifts.length]), [["Ece", 1], ["Zoe", 2], ["Ali", 1]]);
});

test("vardiya sayfası: çubuk birlikte geçen saatleri gösterir, gece yarısını aşan dahil", () => {
  const night = dayShift("ben", "20:00", "04:00", "2026-12-30", "2026-12-31");
  assert.deepEqual(togetherSpan(dayShift("Ali", "00:00", "06:00", "2026-12-31"), night), { left: 50, width: 50 });
  assert.deepEqual(togetherSpan(dayShift("Ece", "18:00", "05:00", "2026-12-30", "2026-12-31"), night), { left: 0, width: 100 });
});

test("vardiya sayfası: o günün işleri; tarihsiz ve gecikmiş yalnız bugün", () => {
  const task = (id: string, dueDate: string | null, more = {}) => ({ id, branchId: "a", status: 0, dueDate: dueDate && `${dueDate}T00:00:00Z`, ...more }) as Parameters<typeof shiftTasks>[0][number];
  const tasks = [task("bugün", "2026-12-30"), task("tarihsiz", null), task("geciken", "2026-12-28"), task("yarın", "2026-12-31"), task("biten", "2026-12-30", { status: 2 }), task("başka şube", "2026-12-30", { branchId: "b" })];
  assert.deepEqual(shiftTasks(tasks, dayShift("ben", "10:00", "18:00"), "2026-12-30").map((t) => t.id), ["bugün", "tarihsiz", "geciken"]);
  assert.deepEqual(shiftTasks(tasks, dayShift("ben", "10:00", "18:00", "2026-12-31"), "2026-12-30").map((t) => t.id), ["yarın"]);
});

// ── İnternet yokken giriş çıkış ──
test("internetsiz giriş: yalnız kişinin bekleyenleri, saat sırasıyla; bozuk kayıt boş sayılır", () => {
  const c = (id: string, userId: string, at: number, leaving = false, error: string | null = null) => ({ id, userId, branchId: "b", leaving, at, token: null, error });
  const raw = JSON.stringify([c("2", "ben", 20, true), c("x", "baskasi", 5), c("1", "ben", 10)]);
  assert.deepEqual(parseClocks(raw, "ben").map((x) => x.id), ["1", "2"]);
  assert.deepEqual(parseClocks("{bozuk", "ben"), []);
  assert.equal(repeatReason([], false), null);
  assert.equal(repeatReason([c("1", "ben", 10)], true), null);
  assert.equal(repeatReason([c("1", "ben", 10)], false), "Girişin zaten telefonda bekliyor.");
  assert.equal(repeatReason([c("1", "ben", 10, false, "reddedildi")], false), null); // kabul edilmeyen engel olmaz
});

test("internetsiz giriş: ulaşılamama ile sunucunun reddi ayrılır", () => {
  for (const err of [new TypeError("x"), new ApiClientError(0, "x"), new ApiClientError(502, "x")]) assert.equal(isUnreachable(err), true);
  for (const status of [400, 401, 403, 409, 500]) assert.equal(isUnreachable(new ApiClientError(status, "x")), false);
});

// ── Puantaj "İçeride" sayısı ──
test("içeride sayısı: çıkışı unutulan, reddedilen ve çıkmış olan sayılmaz", () => {
  const c = (id: string, checkInTime: string, scheduledEnd: string | null, more = {}) =>
    ({ id, checkInTime, scheduledEnd, checkOutTime: null, rejected: false, ...more }) as Parameters<typeof stillInside>[0][number];
  const clocks = [
    c("içeride", "2026-12-31T09:00:00Z", "2026-12-31T17:00:00Z"),
    c("vardiyasız", "2026-12-31T08:00:00Z", null),
    c("dünden unutulan", "2026-12-30T09:00:00Z", "2026-12-30T17:00:00Z"),
    c("vardiyasız unutulan", "2026-12-30T09:00:00Z", null),
    c("reddedilen", "2026-12-31T09:00:00Z", null, { rejected: true }),
    c("çıkmış", "2026-12-31T09:00:00Z", null, { checkOutTime: "2026-12-31T11:00:00Z" }),
  ];
  assert.deepEqual(stillInside(clocks, "2026-12-31T12:00").map((x) => x.id), ["içeride", "vardiyasız"]);
});

test("şube ekranı: vardiya sürerken hiçbir ekran ses vermiyorsa kapalı sayılır", () => {
  const now = "2027-01-04T10:00:00Z";
  const nowMs = Date.parse("2027-01-04T07:00:00Z");
  const shift = { userId: "u", status: ShiftStatus.Published, startTime: "2027-01-04T09:00:00Z", endTime: "2027-01-04T17:00:00Z" };
  const silent = { lastSeenAt: "2027-01-03T20:00:00Z" };
  assert.equal(screensSilent([silent], [shift], now, nowMs), true);
  assert.equal(screensSilent([silent, { lastSeenAt: "2027-01-04T06:55:00Z" }], [shift], now, nowMs), false);
  assert.equal(screensSilent([], [shift], now, nowMs), false);
  assert.equal(screensSilent([silent], [{ ...shift, status: ShiftStatus.Draft }], now, nowMs), false);
});
