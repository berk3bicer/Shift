import assert from "node:assert/strict";
import { test } from "node:test";
import { buildEntries, checkStrip, countedMinutes, dayPeriod, earlyBy, lateBy, matches, movePeriod, periodLabel, periodOf, personSummary, readPeriod, showGroups, type Show } from "@/lib/timeclock-view";

const TODAY = "2026-12-28";
const rest = (patch = {}) => ({ id: "b", startTime: "2026-12-28T12:00:00Z", endTime: "2026-12-28T12:15:00Z", plannedMinutes: 15, rejected: false, waiting: false, endPending: false, ...patch });
const clock = (patch = {}) => ({
  id: "c", userId: "a", userFullName: "Ada", checkInTime: "2026-12-28T09:00:00Z", checkOutTime: "2026-12-28T17:00:00Z", method: "QR", isLate: false,
  scheduledStart: "2026-12-28T09:00:00Z", scheduledEnd: "2026-12-28T17:00:00Z", workedMinutes: 480, corrected: false, rejected: false,
  checkInPending: false, checkOutPending: false, lateLeaveFrom: null, lateLeaveApproved: null, breaks: [], ...patch,
});
const shift = (patch = {}) => ({ id: "s", userId: "b", userFullName: "Bora", status: 1, startTime: "2026-12-28T10:00:00Z", endTime: "2026-12-28T18:00:00Z", ...patch });
const leave = (patch = {}) => ({ id: "l", userId: "b", userFullName: "Bora", startDate: "2026-12-26", endDate: "2026-12-30", type: 0, ...patch });
const build = (patch = {}) => buildEntries({ clocks: [], leaves: [], shifts: [], watched: new Set(["a", "b"]), period: dayPeriod(TODAY), now: `${TODAY}T18:00`, ...patch } as never);
const hit = (patch: object, show: Show, now = `${TODAY}T18:00`) =>
  matches({ kind: "clock", key: "c", userId: "a", at: "", clock: clock(patch) } as never, show, now, { earlyLeaveGraceMinutes: 5 });

test("puantaj dönemi: adresten okuma, adlandırma ve oklar", () => {
  assert.deepEqual(readPeriod({}, TODAY), { from: "2026-12-01", to: "2026-12-31", kind: "month" });
  assert.deepEqual(readPeriod({ month: "2026-11" }, TODAY), { from: "2026-11-01", to: "2026-11-30", kind: "month" });
  assert.equal(readPeriod({ from: "2026-12-21", to: "2026-12-27" }, TODAY).kind, "week");
  assert.deepEqual(readPeriod({ from: "2026-12-05" }, TODAY), dayPeriod("2026-12-05"));
  // Bozuk, gelecekteki ve çok uzun aralık bu aya döner.
  for (const q of [{ from: "2026-02-31" }, { from: "2027-01-05" }, { from: "2026-01-01", to: "2026-12-01" }, { month: "2027-03" }])
    assert.equal(readPeriod(q, TODAY).from, "2026-12-01");
  assert.deepEqual(periodOf("2026-12-09", "2026-12-03"), { from: "2026-12-03", to: "2026-12-09", kind: "range" });
  assert.equal(movePeriod(readPeriod({}, TODAY), -1).to, "2026-11-30");
  assert.equal(movePeriod(dayPeriod("2026-12-01"), -1).from, "2026-11-30");
  assert.deepEqual(movePeriod(periodOf("2026-12-03", "2026-12-09"), 1), { from: "2026-12-10", to: "2026-12-16", kind: "range" });
  assert.equal(periodLabel(periodOf("2026-12-21", "2026-12-27"), TODAY), "21–27 Ara");
  assert.equal(periodLabel(dayPeriod("2025-12-05"), TODAY), "5 Aralık Cuma 2025");
});

test("puantaj satırları: izin kırpılır, giriş yapmayan yalnız gerçekten yoksa yazılır", () => {
  const kinds = (patch: object) => build(patch).map((e) => e.kind);
  assert.deepEqual(kinds({ shifts: [shift()] }), []); // o gün puantaj hiç kullanılmamış
  assert.deepEqual(kinds({ clocks: [clock()], shifts: [shift()] }), ["missing", "clock"]);
  assert.deepEqual(kinds({ clocks: [clock()], shifts: [shift()], leaves: [leave()] }), ["clock", "leave"]);
  assert.deepEqual(kinds({ clocks: [clock()], shifts: [shift({ status: 0 }), shift({ userId: null }), shift({ userId: "z" })] }), ["clock"]);
  assert.deepEqual(kinds({ clocks: [clock()], shifts: [shift()], now: `${TODAY}T10:10` }), ["clock"]); // 15 dk dolmadı
  // Gece yarısından önce giren, dönemden bir gün önceki kayıtla bulunur ama listede görünmez.
  const early = clock({ id: "e", userId: "b", checkInTime: "2026-12-27T23:55:00Z", checkOutTime: "2026-12-28T08:00:00Z", scheduledStart: null });
  assert.deepEqual(kinds({ clocks: [clock(), early], shifts: [shift({ startTime: "2026-12-28T00:00:00Z", endTime: "2026-12-28T08:00:00Z" })] }), ["clock"]);
  const [off] = build({ leaves: [leave()] });
  assert.deepEqual(off.kind === "leave" && [off.from, off.to, off.days], [TODAY, TODAY, 1]);
  // Dünden açık kalan kayıt bugüne bakarken de görünür, eski bir güne bakarken görünmez.
  const open = clock({ checkInTime: "2026-12-26T09:00:00Z", checkOutTime: null });
  assert.equal(build({ clocks: [open] }).length, 1);
  assert.equal(build({ clocks: [open], period: dayPeriod("2026-12-27") }).length, 0);
});

test("puantaj süzgeci: her seçenek kendi kaydını bulur", () => {
  assert.equal(hit({}, "iceride"), false);
  assert.equal(hit({ checkOutTime: null }, "iceride"), true);
  assert.equal(hit({ checkOutTime: null, breaks: [rest({ endTime: null })] }, "molada"), true);
  assert.equal(hit({ checkOutTime: null, breaks: [rest({ startTime: null, endTime: null, waiting: true })] }, "molada"), false); // henüz onaylanmadı
  assert.equal(hit({ isLate: true }, "gec-gelen"), true);
  assert.equal(hit({ checkOutTime: "2026-12-28T16:56:00Z" }, "erken-cikan"), false);
  assert.equal(hit({ checkOutTime: "2026-12-28T16:50:00Z" }, "erken-cikan"), true);
  assert.equal(hit({ lateLeaveFrom: "2026-12-28T17:00:00Z", checkOutTime: "2026-12-28T17:40:00Z" }, "gec-cikan"), true);
  assert.equal(hit({ checkOutTime: null }, "cikis-yok"), true);
  assert.equal(hit({ checkOutTime: null }, "cikis-yok", `${TODAY}T16:00`), false);
  assert.equal(hit({ checkOutTime: null, scheduledEnd: null }, "cikis-yok"), false);
  assert.equal(hit({ breaks: [rest()] }, "mola"), true);
  assert.equal(hit({ breaks: [rest()] }, "mola-asan"), false);
  assert.equal(hit({ breaks: [rest({ endTime: "2026-12-28T12:16:00Z" })] }, "mola-asan"), true);
  assert.equal(hit({ breaks: [rest({ endTime: "2026-12-28T12:40:00Z", plannedMinutes: 0 })] }, "mola-asan"), false);
  assert.equal(hit({ breaks: [rest({ endPending: true })] }, "bekleyen"), true);
  assert.equal(hit({ method: "Added" }, "elle"), true);
  assert.equal(hit({ rejected: true, isLate: true }, "gec-gelen"), false);
  assert.equal(hit({ rejected: true }, "ret"), true);
  const labels = (isCurrent: boolean, seesLeave: boolean) => showGroups({ isCurrent, seesLeave }).map((g) => g.label);
  assert.deepEqual(labels(false, false), ["Giriş ve çıkış", "Mola", "Kayıt"]);
  assert.equal(labels(true, true).length, 5);
});

test("kişi özeti: ret sayılmaz, izin bugüne kadar sayılır", () => {
  const month = readPeriod({}, TODAY);
  const entries = build({ period: month, clocks: [clock({ breaks: [rest()] }), clock({ id: "r", rejected: true, isLate: true })], leaves: [leave({ userId: "a" })] });
  assert.deepEqual(personSummary(entries, TODAY), { days: 1, paid: 0, waiting: 0, rest: 15, late: 0, leave: 3, missing: 0 });
});

test("plana göre fark ve kontrol şeridi", () => {
  const c = clock({ checkInTime: "2026-12-28T09:05:30Z", checkOutTime: "2026-12-28T16:20:00Z", isLate: true });
  assert.equal(Math.floor(lateBy(c as never)), 5);
  assert.equal(earlyBy(c as never), 40);
  assert.equal(earlyBy(clock({ checkOutTime: "2026-12-28T17:30:00Z" }) as never), 0);
  assert.equal(lateBy(clock({ scheduledStart: null }) as never), 0);

  const now = `${TODAY}T20:00`;
  const entries = build({ clocks: [c, clock({ id: "o", checkOutTime: null })], shifts: [shift()], now });
  const strip = (patch = {}) => checkStrip(entries, now, { earlyLeaveGraceMinutes: 5 }, { seesLeave: true, person: false, ...patch })
    .map((s) => [s.value, s.count]);
  assert.deepEqual(strip(), [["cikis-yok", 1], ["gelmeyen", 1], ["gec-gelen", 1], ["erken-cikan", 1]]);
  assert.deepEqual(strip({ seesLeave: false }).map(([v]) => v), ["cikis-yok", "gec-gelen", "erken-cikan"]);
  assert.deepEqual(strip({ person: true }).map(([v]) => v), ["cikis-yok", "erken-cikan"]);
  assert.deepEqual(checkStrip([], now, { earlyLeaveGraceMinutes: 5 }, { seesLeave: true, person: false }), []);
});

test("vardiya içinde çıkıp dönen ne erken çıkmış ne geç gelmiştir", () => {
  const first = clock({ id: "1", checkOutTime: "2026-12-28T12:00:00Z" });
  const second = clock({ id: "2", checkInTime: "2026-12-28T13:00:00Z" });
  const entries = build({ clocks: [first, second] });
  assert.equal(entries.filter((e) => matches(e, "erken-cikan", `${TODAY}T18:00`, { earlyLeaveGraceMinutes: 5 } as never)).length, 0);
  assert.deepEqual(entries.map((e) => e.kind === "clock" && [e.cameBack, e.wentOn]), [[true, false], [false, true]]);
  // Reddedilen dönüş sayılmaz: kişi gerçekten erken çıkmıştır.
  const [, left] = build({ clocks: [first, { ...second, rejected: true }] });
  assert.equal(matches(left, "erken-cikan", `${TODAY}T18:00`, { earlyLeaveGraceMinutes: 5 } as never), true);
});

test("sayılan ve bekleyen toplam: ret ve dönem dışı girmez", () => {
  const entries = build({ clocks: [
    clock({ id: "1", paidMinutes: 450.4 }),
    clock({ id: "2", paidMinutes: 420.4, checkInPending: true }),
    clock({ id: "3", paidMinutes: 30, breaks: [rest({ endPending: true })] }),
    clock({ id: "4", paidMinutes: 100, rejected: true }),
    clock({ id: "5", paidMinutes: 200, checkInTime: "2026-12-27T09:00:00Z", checkOutTime: null }), // dünden açık: uyarı için listede
  ] });
  assert.equal(entries.length, 5);
  const { paid, waiting } = countedMinutes(entries);
  assert.deepEqual([Math.round(paid), Math.round(waiting)], [901, 450]);
});

test("izinli ama giriş yapmış: izni kapsayan günün girişi; reddedilen ve izin görmeyen hariç", () => {
  const entries = build({ clocks: [clock({ userId: "b" }), clock({ id: "r", userId: "b", rejected: true }), clock({ id: "x" })], leaves: [leave()] });
  const rules = { earlyLeaveGraceMinutes: 5 };
  assert.deepEqual(entries.filter((e) => matches(e, "izin-cakisma", `${TODAY}T18:00`, rules)).map((e) => e.key), ["c"]);
  const strip = (seesLeave: boolean) => checkStrip(entries, `${TODAY}T18:00`, rules, { seesLeave, person: false }).map((s) => s.value);
  assert.ok(strip(true).includes("izin-cakisma") && !strip(false).includes("izin-cakisma"));
  const options = (seesLeave: boolean) => showGroups({ isCurrent: true, seesLeave }).flatMap((g) => g.options.map((o) => o.value));
  assert.ok(options(true).includes("izin-cakisma") && !options(false).includes("izin-cakisma"));
});
