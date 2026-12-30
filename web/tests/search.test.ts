import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_PERMISSIONS, Permission } from "@/lib/permissions";
import type { Access } from "@/lib/roles";
import { MANAGER_PLACES, placesFor, search, STAFF_PLACES } from "@/components/shell/search";

const web = join(import.meta.dirname, "..");
const sources = (dir: string): string =>
  readdirSync(join(web, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => readFileSync(join(web, dir, f), "utf8"))
    .join("\n");

const owner = { roles: ["Owner"], permissions: ALL_PERMISSIONS } as unknown as Access;
const staff = { roles: ["Staff"], permissions: 0 } as unknown as Access;
const labels = (me: Access, q: string, pilot = false, extras?: { tips: boolean; documents: boolean }) =>
  search(placesFor(me, pilot, extras), q).map((h) => h.label);

test("arama: gösterilecek her ad ekranda gerçekten var", () => {
  const all = sources("components") + sources("app");
  for (const p of [...MANAGER_PLACES, ...STAFF_PLACES]) {
    if (p.at) assert.ok(all.includes(p.at), `${p.label}: "${p.at}" kaynakta yok`);
    if (p.menu) assert.ok(all.includes(`"${p.menu}"`), `${p.label}: "${p.menu}" menüsü yok`);
  }
});

test("arama: her yerin sayfası menüde var, aynı ad iki kez yok", () => {
  const inside = placesFor(owner, false).filter((p) => p.page);
  assert.equal(inside.length, MANAGER_PLACES.length);
  assert.equal(new Set(inside.map((p) => `${p.href} ${p.label}`)).size, inside.length);
  assert.equal(placesFor(staff, false, { tips: true, documents: true }).filter((p) => p.page).length, STAFF_PLACES.length);
});

test("arama: mola yazınca ayarı bulur, Türkçe harf ve ek fark etmez", () => {
  assert.equal(labels(owner, "mola")[0], "Giriş, çıkış ve mola");
  for (const q of ["mola", "MOLA", "molayı"]) assert.ok(labels(owner, q).includes("Giriş, çıkış ve mola"), q);
  assert.ok(labels(owner, "giris cikis").includes("Giriş, çıkış ve mola"));
  assert.equal(labels(owner, "izin")[0], "İzinler");
  assert.ok(labels(staff, "mola", false, { tips: false, documents: false }).includes("Molaya çık"));
  assert.deepEqual(labels(owner, "zzzz"), []);
});

test("arama: pilotta kapalı ve yetkisiz iş çıkmaz", () => {
  assert.ok(!labels(owner, "çarpan", true).includes("Mesai çarpanları"));
  assert.ok(!labels(staff, "avans", true, { tips: false, documents: false }).includes("Avans iste"));
  const clockOnly = { roles: ["Manager"], permissions: Permission.TimeClock } as unknown as Access;
  const seen = placesFor(clockOnly, false).map((p) => p.label);
  for (const hidden of ["Elle giriş-çıkış ekle", "Bordro dosyası", "Kişi ekle", "Onaylar kime gitsin?"]) assert.ok(!seen.includes(hidden), hidden);
  assert.ok(seen.includes("QR kodunu göster"));
});
