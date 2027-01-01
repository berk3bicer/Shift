"use client";

import { useState, type FormEvent } from "react";
import { addStockItems, ApiClientError } from "@/lib/api-client";
import type { StockItemDto, SupplierDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";
import { Options, PLACES, UNITS } from "./ItemForm";

const MAX = 200;

/** Listeden ekle: her satır bir ürün; yeri, birimi ve tedarikçisi ortak. Sınırlar sonra tek tek yazılır. */
export default function ItemListForm({ branchId, items, suppliers, onClose, onSaved }: {
  branchId: string;
  items: StockItemDto[];
  suppliers: SupplierDto[];
  onClose: () => void;
  onSaved: (added: number, skipped: number) => void;
}) {
  const [text, setText] = useState("");
  const [group, setGroup] = useState("");
  const [unit, setUnit] = useState("adet");
  const [supplierId, setSupplierId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = text.split("\n").map((n) => n.trim()).filter(Boolean);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (names.length === 0) return setError("En az bir ürün adı yaz.");
    if (names.length > MAX) return setError(`Tek seferde en çok ${MAX} ürün eklenir.`);
    setSaving(true);
    setError(null);
    try {
      const added = await addStockItems({ branchId, names, group: group.trim() || null, unit, supplierId: supplierId || null });
      onSaved(added, names.length - added);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ürünler eklenemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Listeden ekle" description="Aynı yerde duran, aynı birimle saydığın ürünleri birlikte ekle." size="lg" dismissible={!saving} onClose={onClose}>
      <form onSubmit={submit} className="contents">
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Ürünler" htmlFor="stock-list" hint="Her satıra bir ürün. Listede olanlar yeniden eklenmez.">
            <Textarea id="stock-list" data-autofocus rows={7} placeholder={"Süt\nYulaf sütü\nKrema"} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Birim" htmlFor="stock-list-unit">
              <Input id="stock-list-unit" required maxLength={15} list="stock-list-units" value={unit} onChange={(e) => setUnit(e.target.value)} />
              <Options id="stock-list-units" used={items.map((i) => i.unit)} common={UNITS} />
            </Field>
            <Field label="Depodaki yeri" htmlFor="stock-list-place" optional>
              <Input id="stock-list-place" maxLength={40} list="stock-list-places" value={group} onChange={(e) => setGroup(e.target.value)} />
              <Options id="stock-list-places" used={items.map((i) => i.group)} common={PLACES} />
            </Field>
            {suppliers.length > 0 && (
              <Field label="Tedarikçi" htmlFor="stock-list-supplier" optional>
                <Select id="stock-list-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">Seçilmedi</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{names.length > 1 ? `${names.length} ürünü ekle` : "Ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
