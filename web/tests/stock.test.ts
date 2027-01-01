import { test } from "node:test";
import assert from "node:assert/strict";
import { byGroup, deliveryText, expectedText, inOrderUnit, level, NO_GROUP, nextDelivery, orderText, packed, parseQuantity, quantityInput, toOrder, toUnits } from "@/lib/stock";
import { StockState, type StockItemDto, type SupplierDto } from "@/lib/types";

const item = (over: Partial<StockItemDto>): StockItemDto => ({
  id: over.name ?? "x", name: "Süt", group: null, unit: "lt", packName: null, packSize: null, supplierId: null, minLevel: 0, parLevel: 0,
  onHand: null, countedAt: null, countedBy: null, onOrder: 0, suggested: 0, state: StockState.Unknown, reportedOut: false, ...over,
});
const koli = { unit: "lt", packName: "koli", packSize: 12 };

test("stok: miktar Türkçe yazılır, okunamayan NaN olur", () => {
  const cases: [string, number | null][] = [["", null], [" ", null], ["12", 12], ["2,5", 2.5], ["2.5", 2.5], ["1.250", 1250], ["1.250,75", 1250.75], ["0", 0], ["0,05", 0.05]];
  for (const [text, n] of cases) assert.equal(parseQuantity(text), n, text);
  for (const text of ["abc", "-3", "1,234", "0.125", "100001", "1,2,3", "3 kg"]) assert.ok(Number.isNaN(parseQuantity(text)), text);
  for (const n of [0, 2.5, 1250, 1250.75]) assert.equal(parseQuantity(quantityInput(n)), n);
});

test("stok: koli yazısı yalnız tam bölününce, miktar yuvarlanıp değişmez", () => {
  assert.equal(packed(36, koli), "3 koli (36 lt)");
  assert.equal(packed(40, koli), "40 lt");
  assert.equal(packed(2.5, item({ unit: "kg" })), "2,5 kg");
  assert.equal(inOrderUnit(36, koli), koli);
  assert.equal(inOrderUnit(40, koli).packSize, null);
  assert.equal(toUnits(3, koli), 36);
  assert.equal(toUnits(0.1, { unit: "kg", packName: "kasa", packSize: 0.3 }), 0.03);
});

test("stok: sipariş zamanı firmaya göre; yoldaki ürün çıkmaz, deftere yazılan girer", () => {
  const firm = { id: "f", name: "Süt Ana" } as SupplierDto;
  const groups = toOrder([
    item({ name: "a", supplierId: "f", state: StockState.Low }),
    item({ name: "b", supplierId: "f", state: StockState.Out, onOrder: 5 }),
    item({ name: "c", state: StockState.Ok, reportedOut: true }),
    item({ name: "d", supplierId: "f", state: StockState.Ok }),
  ], [firm]);
  assert.deepEqual(groups.map((g) => [g.supplier?.id ?? null, g.items.map((i) => i.name)]), [["f", ["a"]], [null, ["c"]]]);
});

test("stok: depo yerleri Türkçe sırada, yeri yazılmayan sonda", () => {
  assert.deepEqual(byGroup([item({ name: "a" }), item({ name: "b", group: "Şarküteri" }), item({ name: "c", group: "Soğuk dolap" })]).map((g) => g.name), ["Soğuk dolap", "Şarküteri", NO_GROUP]);
});

test("stok: teslimat günü yarından başlar", () => {
  // 2027-01-02 Cumartesi
  assert.equal(nextDelivery(0, "2027-01-02"), null);
  assert.equal(nextDelivery(1 << 5, "2027-01-02"), "2027-01-09"); // yine Cumartesi: bir hafta sonra
  assert.equal(nextDelivery((1 << 0) | (1 << 3), "2027-01-02"), "2027-01-04");
  assert.equal(deliveryText(127), "Her gün");
  assert.equal(deliveryText((1 << 0) | (1 << 3)), "Pzt, Per");
});

test("stok: beklenen gün bugüne göre yazılır", () => {
  assert.equal(expectedText(null, "2027-01-02"), null);
  assert.deepEqual(expectedText("2026-12-31", "2027-01-02"), { text: "2 gün gecikti", late: true });
  assert.equal(expectedText("2027-01-02", "2027-01-02")?.text, "Bugün bekleniyor");
  assert.equal(expectedText("2027-01-05", "2027-01-02")?.text, "5 Ocak Salı bekleniyor");
});

test("stok: sipariş metni", () => {
  const lines = [{ name: "Süt", quantity: 36, ...koli }, { name: "Krema", quantity: 4, unit: "lt", packName: null, packSize: null }];
  assert.equal(orderText({ lines, expectedOn: "2027-01-05", note: "Sabah gelsin" }, "Kadıköy"),
    "Merhaba, Kadıköy için siparişimiz:\n\n- Süt: 3 koli (36 lt)\n- Krema: 4 lt\n\nTeslimat: 5 Ocak Salı\nNot: Sabah gelsin");
  assert.ok(orderText({ lines, expectedOn: null, note: null }, "Moda").endsWith("- Krema: 4 lt"));
});

test("stok: seviye çubuğu taşmaz, ölçek yoksa çizilmez", () => {
  assert.equal(level({ onHand: 5, minLevel: 0, parLevel: 0 }), null);
  assert.equal(level({ onHand: null, minLevel: 5, parLevel: 20 }), null);
  assert.deepEqual(level({ onHand: 5, minLevel: 4, parLevel: 20 }), { fill: 25, mark: 20 });
  assert.equal(level({ onHand: 50, minLevel: 4, parLevel: 20 })?.fill, 100);
});
