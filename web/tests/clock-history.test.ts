import assert from "node:assert/strict";
import { test } from "node:test";
import { historyByline, historySentence } from "@/lib/clock-history";
import { ClockChangeKind as Kind, type ClockChangeDto } from "@/lib/types";

const at = (time: string, day = "2026-12-28") => `${day}T${time}:00Z`;
const change = (kind: Kind, patch: Partial<ClockChangeDto> = {}): ClockChangeDto =>
  ({ kind, at: "2026-12-30T11:05:00Z", byName: "Ayşe Yılmaz", fromIn: null, fromOut: null, toIn: at("09:00"), toOut: at("17:00"), note: null, ...patch });

test("kaydın geçmişi: cümleler", () => {
  assert.equal(historySentence(change(Kind.Added)), "Kayıt eklendi: 09:00 – 17:00");
  assert.equal(historySentence(change(Kind.Corrected, { fromIn: at("09:00") })), "Saat düzeltildi: 09:00 – … yerine 09:00 – 17:00");
  assert.equal(historySentence(change(Kind.Corrected, { fromIn: at("09:00"), fromOut: at("17:00") })), "Kayıt düzeltildi, saatler aynı: 09:00 – 17:00");
  assert.equal(historySentence(change(Kind.Corrected, { fromIn: at("09:00", "2026-12-27"), fromOut: at("17:00", "2026-12-27") })),
    "Saat düzeltildi: 27 Ara 09:00 – 17:00 yerine 28 Ara 09:00 – 17:00");
  assert.equal(historySentence(change(Kind.LateLeaveRejected)), "Geç çıkış reddedildi");
  assert.equal(historySentence(change(Kind.BreakDeleted, { fromIn: at("12:00"), fromOut: at("12:30"), toIn: null, toOut: null })), "Mola silindi: 12:00 – 12:30");
  assert.equal(historySentence(change(Kind.BreakCorrected, { toIn: at("12:00"), toOut: null })), "Mola düzeltildi: 12:00 – …");
});

test("kaydın geçmişi: kim ve ne zaman", () => {
  assert.equal(historyByline(change(Kind.Added)), "Ayşe Yılmaz, 30 Ara 14:05");
  assert.equal(historyByline(change(Kind.Added, { byName: null })), "Bilinmeyen kişi, 30 Ara 14:05");
});
