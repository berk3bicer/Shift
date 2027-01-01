"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, saveStockItem } from "@/lib/api-client";
import { parseQuantity, quantityInput } from "@/lib/stock";
import type { StockItemDto, SupplierDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";
import QuantityInput from "./QuantityInput";

export const UNITS = ["adet", "kg", "gr", "lt", "ml", "paket", "şişe"];
export const PLACES = ["Soğuk dolap", "Derin dondurucu", "Kuru depo", "Bar", "Temizlik"];

/** Yazarken öneri veren kutuların listesi: daha önce yazılanlar önce. */
export function Options({ id, used, common }: { id: string; used: (string | null)[]; common: string[] }) {
  return (
    <datalist id={id}>
      {[...new Set([...used.filter((x): x is string => !!x), ...common])].map((x) => <option key={x} value={x} />)}
    </datalist>
  );
}

export default function ItemForm({ editing, branchId, items, suppliers, onClose, onSaved }: {
  editing: StockItemDto | null;
  branchId: string;
  items: StockItemDto[];
  suppliers: SupplierDto[];
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [group, setGroup] = useState(editing?.group ?? "");
  const [unit, setUnit] = useState(editing?.unit ?? "");
  const [packName, setPackName] = useState(editing?.packName ?? "");
  const [packSize, setPackSize] = useState(quantityInput(editing?.packSize ?? null));
  const [supplierId, setSupplierId] = useState(editing?.supplierId ?? "");
  const [min, setMin] = useState(editing?.minLevel ? quantityInput(editing.minLevel) : "");
  const [par, setPar] = useState(editing?.parLevel ? quantityInput(editing.parLevel) : "");
  const [onHand, setOnHand] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unitName = unit.trim() || "birim";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const [size, minLevel, parLevel, have] = [packSize, min, par, onHand].map(parseQuantity);
    if ([size, minLevel, parLevel, have].some(Number.isNaN)) return setError("Miktarları sayı olarak yaz. Örnek: 12 ya da 2,5.");
    if (!!packName.trim() !== (size !== null)) return setError("Koliyle alıyorsan adını ve içindeki miktarı birlikte yaz.");
    if (parLevel && parLevel <= (minLevel ?? 0)) return setError("Hedef miktar, uyarı sınırından büyük olmalı.");
    setSaving(true);
    setError(null);
    try {
      await saveStockItem({
        id: editing?.id ?? null, branchId, name, group: group.trim() || null, unit, packName: packName.trim() || null, packSize: size,
        supplierId: supplierId || null, minLevel: minLevel ?? 0, parLevel: parLevel ?? 0, onHand: editing ? null : have,
      });
      onSaved(name.trim());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ürün kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Ürünü düzenle" : "Ürün ekle"} size="lg" dismissible={!saving} onClose={onClose}>
      <form onSubmit={submit} className="contents">
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Ürün adı" htmlFor="stock-name">
            <Input id="stock-name" data-autofocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Birim" htmlFor="stock-unit" hint="Sayarken ne ile sayıyorsan: lt, kg, adet.">
              <Input id="stock-unit" required maxLength={15} list="stock-units" value={unit} onChange={(e) => setUnit(e.target.value)} />
              <Options id="stock-units" used={items.map((i) => i.unit)} common={UNITS} />
            </Field>
            <Field label="Depodaki yeri" htmlFor="stock-place" optional hint="Sayım bu sırayla yapılır.">
              <Input id="stock-place" maxLength={40} list="stock-places" value={group} onChange={(e) => setGroup(e.target.value)} />
              <Options id="stock-places" used={items.map((i) => i.group)} common={PLACES} />
            </Field>
          </div>

          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <Field label="Uyarı sınırı" htmlFor="stock-min" optional hint="Buna inince azaldı sayılır.">
              <QuantityInput id="stock-min" unit={unitName} value={min} onValue={setMin} />
            </Field>
            <Field label="Hedef miktar" htmlFor="stock-par" optional hint="Sipariş önerisi buraya tamamlar.">
              <QuantityInput id="stock-par" unit={unitName} value={par} onValue={setPar} />
            </Field>
            {!editing && (
              <Field label="Şu an elde kaç var" htmlFor="stock-have" optional hint="Bilmiyorsan boş bırak, sayımda yazarsın.">
                <QuantityInput id="stock-have" unit={unitName} value={onHand} onValue={setOnHand} />
              </Field>
            )}
          </div>

          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <Field label="Tedarikçi" htmlFor="stock-supplier" className="sm:col-span-2" optional hint={suppliers.length === 0 ? "Önce Tedarikçiler bölümünden firma ekle, sonra buradan seç." : undefined}>
              <Select id="stock-supplier" disabled={suppliers.length === 0} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Seçilmedi</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Paketle alıyorsan adı" htmlFor="stock-pack" optional hint="Örnek: koli, çuval, kasa.">
              <Input id="stock-pack" maxLength={15} value={packName} onChange={(e) => setPackName(e.target.value)} />
            </Field>
            <Field label={`Bir ${packName.trim() || "pakette"}${packName.trim() ? " içinde" : ""} kaç ${unitName} var`} htmlFor="stock-pack-size" optional>
              <QuantityInput id="stock-pack-size" unit={unitName} value={packSize} onValue={setPackSize} />
            </Field>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
