"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, deleteSupplier, saveSupplier } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { isPhone } from "@/lib/phone";
import { WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/stock";
import type { SupplierDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Textarea, useConfirm } from "@/components/ui";

export default function SupplierForm({ editing, branchId, onClose, onSaved }: {
  editing: SupplierDto | null;
  branchId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [email, setEmail] = useState(editing?.email ?? "");
  const [days, setDays] = useState(editing?.deliveryDays ?? 0);
  const [note, setNote] = useState(editing?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const badPhone = !isPhone(phone);

  async function run(work: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError(null);
    try {
      await work();
      onSaved(message);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (badPhone) return;
    void run(
      () => saveSupplier({ id: editing?.id ?? null, branchId, name, phone: phone.trim() || null, email: email.trim() || null, deliveryDays: days, note: note.trim() || null }),
      editing ? "Tedarikçi güncellendi." : `${name.trim()} eklendi.`,
    );
  }

  async function remove() {
    const ok = await confirm({
      title: `${editing!.name} silinsin mi?`,
      description: "Bu şubedeki iletişim bilgisi ve notu silinir, ürünleri tedarikçisiz kalır. Siparişi varsa firma adı orada kalır; bu bir kişinin adıysa silmeden önce değiştirebilirsin.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (ok) await run(() => deleteSupplier(editing!.id), `${editing!.name} silindi.`);
  }

  return (
    <>
      {confirmDialog}
      <Modal title={editing ? "Tedarikçiyi düzenle" : "Tedarikçi ekle"} dismissible={!saving} onClose={onClose}>
        <form onSubmit={submit} className="contents">
          <ModalBody>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Firma adı" htmlFor="supplier-name" hint="Kişi adı değil, firma adı yaz. Yalnız sipariş için gereken iletişim bilgisi yeter.">
              <Input id="supplier-name" data-autofocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Sipariş telefonu" htmlFor="supplier-phone" optional hint="Cep numarasıysa siparişi WhatsApp'ta açabilirsin." error={badPhone && "Telefon numarası geçersiz. Örnek: 0532 123 45 67"}>
              <Input id="supplier-phone" type="tel" maxLength={25} aria-invalid={badPhone || undefined} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Sipariş e-postası" htmlFor="supplier-email" optional>
              <Input id="supplier-email" type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Teslimat günleri</legend>
              <div className="flex gap-1.5">
                {WEEKDAYS_SHORT.map((d, i) => {
                  const on = (days & (1 << i)) !== 0;
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      aria-label={WEEKDAYS[i]}
                      onClick={() => setDays((cur) => cur ^ (1 << i))}
                      className={cn(
                        "h-10 min-w-0 flex-1 rounded-lg border text-[13px] font-medium transition-colors desk:h-9",
                        on ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong bg-surface text-muted hover:bg-subtle",
                      )}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-muted">Siparişin beklenen günü buna göre önerilir.</p>
            </fieldset>
            <Field label="Not" htmlFor="supplier-note" optional hint="Örnek: siparişi bir gün önce saat 17.00'ye kadar alıyor. Kişisel bilgi yazma.">
              <Textarea id="supplier-note" rows={2} maxLength={300} className="min-h-16!" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </ModalBody>
          <ModalFooter>
            {editing && <Button type="button" variant="danger-soft" className="sm:mr-auto" disabled={saving} onClick={remove}>Sil</Button>}
            <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
            <Button type="submit" loading={saving} disabled={badPhone}>Kaydet</Button>
          </ModalFooter>
        </form>
      </Modal>
    </>
  );
}
