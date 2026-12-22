import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { unavailabilityFor } from "@/lib/availability";
import { notificationTarget } from "@/lib/notification-target";
import { doneRate, isLate, isOut, limitLabel, parseAmount, repeatLabel, runsOn } from "@/lib/checklist";
import { arrivalOptions } from "@/lib/cover";
import { estimateLaborCost } from "@/lib/labor-cost";
import { byDay, dayLabel, dueLabel, isOpenNote, isTracked, taskDraft } from "@/lib/notes";
import { columnChunks, logNotes, logTables } from "@/lib/logbook";
import { minBreakMinutes, shiftMinutes } from "@/lib/labor-rules";
import { isPhone, telHref, whatsappHref } from "@/lib/phone";
import { audienceText, formatScore, nearestScore, overdueThanks, reasonText } from "@/lib/pulse";
import { firstUnpublishedWeek, weeksToRemind } from "@/lib/publish-reminder";
import { canDecideFor, hasLeft, homePathFor } from "@/lib/roles";
import { workingBranch } from "@/lib/staff-branch";
import { TRAINING_PRESETS, cardsFor, dayNo, newcomerProgress } from "@/lib/training";
import { stateText } from "@/lib/documents";
import { isNewPosition, parseStaffList, rowProblem } from "@/lib/staff-list";
import { planItems, planShifts, planTotal } from "@/lib/week-plan";
import { parseShare, splitTips } from "@/lib/tips";
import { subscriptionNotice } from "@/lib/subscription";
import { daysTone, endingSoon, trialColumns } from "@/lib/trials";
import { NoteCategory, RoleType, SubscriptionState, type AdminTenantDto, type AvailabilityDto, type PositionDto, type ShiftDto, type StaffDto, type TrainingCardDto, type TrainingPersonDto, type SubscriptionStatus } from "@/lib/types";
import { footerNavFor, navFor } from "@/components/shell/nav";

const TYPES = Array.from({ length: 45 }, (_, i) => i);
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

test("eğitim: hazır örnekler kaydedilebilir uzunlukta", () => {
  for (const p of TRAINING_PRESETS) {
    assert.ok(p.title.length <= 80 && p.steps.length >= 1 && p.steps.length <= 12, p.title);
    assert.ok(p.steps.every((s) => s.length <= 200) && (p.day === null || (p.day >= 1 && p.day <= 14)), p.title);
  }
});

test("belgeler: durum açıkça yazar", () => {
  const doc = (state: number, expiresOn: string | null = null) => ({ typeId: "t", name: "Belge", state, expiresOn });
  assert.deepEqual([doc(0), doc(1), doc(1, "2027-03-05"), doc(2, "2027-01-05"), doc(3, "2026-12-01")].map((d) => stateText(d).text),
    ["Eksik", "Var", "Var, 5 Mart 2027 gününe kadar", "5 Ocak 2027 günü doluyor", "Süresi doldu, 1 Aralık 2026"]);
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
  assert.deepEqual(one("Can\tEr\tcan@kafe.com"), ["Can Er|can@kafe.com|"]);
  assert.deepEqual(one("can@kafe.com"), ["|can@kafe.com|"]);
  assert.deepEqual(one("Can Er 0532 111 22 33"), ["Can Er||"]); // e-postası olmayan da düşmez
  assert.deepEqual(one(""), []);
});

test("personel listesi: satırın eksiği göndermeden önce söylenir", () => {
  const r = (fullName: string, email: string) => ({ fullName, email, position: "" });
  const all = [r("A", "a@kafe.com"), r("B", " A@Kafe.com "), r("", "c@kafe.com"), r("D", ""), r("E", "ayşe@kafe.com"), r("F", "f@kafe"), r("G", "Ekip@Kafe.com")];
  assert.deepEqual(all.map((x) => rowProblem(x, all, ["ekip@kafe.com"])),
    [null, "Bu e-posta listede iki kez var.", "Ad soyad eksik.", "E-posta eksik.", "E-posta geçersiz.", "E-posta geçersiz.", "Zaten ekipte."]);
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
