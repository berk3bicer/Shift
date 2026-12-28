import assert from "node:assert/strict";
import { test } from "node:test";
import { clashWith, giveBlockedReason, groupByDay, tradeBlockedReason, tradeSides, weekCount } from "@/lib/shift-swap";
import { myWeeks } from "@/lib/my-weeks";
import { ShiftStatus, type TradeShiftDto } from "@/lib/types";

const NOW = "2026-12-28T12:00";
const shift = (id: string, day: string, from: string, to: string, status = ShiftStatus.Published, endDay = day) =>
  ({ id, startTime: `${day}T${from}:00Z`, endTime: `${endDay}T${to}:00Z`, positionName: "Barista", positionColor: null, status });

test("havuz: yalnız başlamamış, yayındaki ve havuzda olmayan vardiya bırakılır", () => {
  const next = shift("a", "2026-12-31", "10:00", "18:30");
  assert.equal(giveBlockedReason(next, [], NOW), null);
  assert.match(giveBlockedReason(shift("b", "2026-12-28", "10:00", "18:00"), [], NOW)!, /Başlamış/);
  assert.equal(giveBlockedReason(next, [{ shiftId: "a", awaitingApproval: false }], NOW), "Bu vardiya zaten havuzda.");
  assert.match(giveBlockedReason(next, [{ shiftId: "a", awaitingApproval: true }], NOW)!, /onayı bekleniyor/);
  assert.equal(giveBlockedReason({ ...next, status: ShiftStatus.UpForGrabs }, [], NOW), "Bu vardiya zaten havuzda.");
  assert.match(giveBlockedReason({ ...next, status: ShiftStatus.Filled }, [], NOW)!, /takas önerebilirsin/);
});

test("takas: havuzdan alınan vardiya sunulur, havuzdaki sunulmaz", () => {
  const next = shift("a", "2026-12-31", "10:00", "18:30", ShiftStatus.Filled);
  assert.equal(tradeBlockedReason(next, NOW), null);
  assert.equal(tradeBlockedReason({ ...next, status: undefined }, NOW), null); // arkadaşın vardiyası
  assert.match(tradeBlockedReason({ ...next, status: ShiftStatus.UpForGrabs }, NOW)!, /havuzda/);
});

test("havuz listesi güne göre, erken saat önce gruplanır", () => {
  const groups = groupByDay([shift("c", "2027-01-02", "09:00", "17:00"), shift("b", "2026-12-31", "16:00", "23:00"), shift("a", "2026-12-31", "08:00", "12:00")]);
  assert.deepEqual(groups.map((g) => [g.day, g.items.map((s) => s.id)]), [["2026-12-31", ["a", "b"]], ["2027-01-02", ["c"]]]);
});

test("çakışma: saatler kesişirse durdurur, yalnız aynı günse bilgi verir", () => {
  const mine = [shift("m", "2026-12-31", "10:00", "18:30")];
  assert.equal(clashWith(shift("x", "2026-12-31", "18:00", "22:00"), mine)?.overlaps, true);
  assert.equal(clashWith(shift("x", "2026-12-31", "18:30", "22:00"), mine)?.overlaps, false);
  assert.equal(clashWith(shift("x", "2027-01-01", "10:00", "18:00"), mine), null);
  // Geceyi aşan vardiya ertesi sabahla çakışır.
  const night = [shift("n", "2026-12-31", "22:00", "06:00", ShiftStatus.Published, "2027-01-01")];
  assert.equal(clashWith(shift("x", "2027-01-01", "05:00", "12:00"), night)?.overlaps, true);
});

test("takas yönü bakan kişiye göre döner", () => {
  const side = (id: string) => [{ id } as TradeShiftDto];
  const trade = { requesterUserId: "ali", requesterShifts: side("ali-vardiya"), targetShifts: side("elif-vardiya") };
  assert.equal(tradeSides(trade, "ali").give[0].id, "ali-vardiya");
  assert.equal(tradeSides(trade, "elif").give[0].id, "elif-vardiya");
  assert.equal(tradeSides(trade, "elif").get[0].id, "ali-vardiya");
});

test("seçici en az dört hafta gösterir, boş haftalar da kalır", () => {
  assert.equal(weekCount([], "2026-12-28"), 4);
  assert.equal(weekCount([shift("z", "2027-02-01", "09:00", "17:00")], "2026-12-28"), 6);
  assert.equal(myWeeks([], [], "2026-12-28", 4, 4).length, 4);
  assert.equal(myWeeks([], [], "2026-12-28").length, 2);
});
