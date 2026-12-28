"use client";

import { useState, type FormEvent } from "react";
import { addExpense, addPayItem, ApiClientError } from "@/lib/api-client";
import { addDaysIso, todayIso } from "@/lib/date";
import { shiftMonth } from "@/lib/hours";
import { monthName, parseMoney } from "@/lib/pay";
import { PAY_KIND } from "@/lib/status";
import { PayKind } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select, Textarea } from "@/components/ui";
import PartsFields from "./PartsFields";

// Sahibin elle yazdığı kalem: avans, kesinti, ek ödeme ya da (kimseye yazılmayan) gider.
const EXPENSE = -1;

export default function PayItemModal({
  people,
  userId: preset,
  month,
  expenses,
  onClose,
  onSaved,
}: {
  people: { id: string; name: string }[];
  /** Pusuladan açıldıysa kişi bellidir. */
  userId?: string;
  month: string; // yyyy-MM
  /** Verilirse "Gider" de seçilir (yalnız Avans sayfasında, sahipte). */
  expenses?: { branches: { id: string; name: string }[] };
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const today = todayIso();
  const [userId, setUserId] = useState(preset ?? "");
  const [kind, setKind] = useState<number>(PayKind.Advance);
  const [amountText, setAmount] = useState("");
  const [givenOn, setGivenOn] = useState(today);
  const [payMonth, setPayMonth] = useState(month);
  const [parts, setParts] = useState(1);
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [branchId, setBranchId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const expense = kind === EXPENSE;
  const amount = parseMoney(amountText);
  // Hesap ayı, işlem gününden en çok bir ay önce ya da on iki ay sonra (sunucu kuralı).
  const given = (givenOn || today).slice(0, 7);
  const months = Array.from({ length: 14 }, (_, i) => shiftMonth(given, i - 1));
  const chosenMonth = months.includes(payMonth) ? payMonth : given;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!expense && !userId) return setError("Kişiyi seç.");
    if (expense && !title.trim()) return setError("Giderin başlığını yaz.");
    if (amount === null) return setError("Tutarı sıfırdan büyük, en çok 1.000.000 TL olarak yaz.");
    if (!givenOn) return setError(expense ? "Harcama gününü seç." : "Veriliş gününü seç.");
    if (kind === PayKind.Deduction && !note.trim()) return setError("Kesintinin nedenini yaz.");
    setSaving(true);
    setError(null);
    try {
      if (expense) {
        await addExpense({ title: title.trim(), amount, spentOn: givenOn, branchId: branchId || null, note: note.trim() || null });
        // Gider harcama gününün ayında görünür; açık olan ay farklıysa söylenir.
        onSaved(givenOn.startsWith(month) ? "Gider eklendi." : `Gider eklendi. ${monthName(givenOn.slice(0, 7), month.slice(0, 4))} ayında görünür.`);
        return;
      }
      await addPayItem({
        userId,
        kind,
        amount,
        givenOn,
        month: `${chosenMonth}-01`,
        parts: kind === PayKind.Advance ? parts : 1,
        note: note.trim() || null,
        title: kind === PayKind.Bonus ? title.trim() || null : null,
      });
      onSaved(`${PAY_KIND[kind]} eklendi.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : expense ? "Gider eklenemedi." : "Kalem eklenemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Kalem ekle" onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <SegmentedControl<number>
            label="Kalem türü"
            className="w-full [&>button]:grow max-[359px]:[&>button]:px-1.5"
            value={kind}
            onChange={(next) => {
              setKind(next);
              setTitle("");
              setError(null);
            }}
            options={[
              ...[PayKind.Advance, PayKind.Deduction, PayKind.Bonus].map((k) => ({ value: k as number, label: PAY_KIND[k] })),
              ...(expenses ? [{ value: EXPENSE, label: "Gider" }] : []),
            ]}
          />
          {!preset && !expense && (
            <Field label="Kişi" htmlFor="pay-user">
              <Select id="pay-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Kişi seç</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
          )}
          {expense && (
            <Field label="Başlık" htmlFor="pay-title">
              <Input id="pay-title" maxLength={80} autoComplete="off" placeholder="Ör. Temizlik malzemesi" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          )}
          {kind === PayKind.Bonus && (
            <Field label="Başlık" htmlFor="pay-title" optional>
              <Input id="pay-title" maxLength={60} autoComplete="off" placeholder="Ör. Yol yardımı" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <Field label="Tutar (TL)" htmlFor="pay-amount">
              <Input id="pay-amount" inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={amountText} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label={expense ? "Harcama günü" : "Veriliş günü"} htmlFor="pay-given">
              <Input id="pay-given" type="date" min={addDaysIso(today, -365)} max={today} value={givenOn} onChange={(e) => setGivenOn(e.target.value)} />
            </Field>
          </div>
          {!expense && (
            <Field label="Hangi ayın hesabına" htmlFor="pay-month">
              <Select id="pay-month" value={chosenMonth} onChange={(e) => setPayMonth(e.target.value)}>
                {months.map((m) => (
                  <option key={m} value={m}>{monthName(m, "")}</option>
                ))}
              </Select>
            </Field>
          )}
          {expenses && expense && expenses.branches.length > 1 && (
            <Field label="Şube" htmlFor="pay-branch" optional>
              <Select id="pay-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Bütün işletme</option>
                {expenses.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
          )}
          {kind === PayKind.Advance && <PartsFields id="pay-parts" amount={amount} month={chosenMonth} parts={parts} onChange={setParts} />}
          {kind === PayKind.Deduction && (
            <Alert tone="info">
              Ceza kesintisi yalnız sözleşmede yazan sebeple yapılabilir, ayda iki günlük ücreti geçemez ve işletmede kalmaz,
              bakanlığın hesabına yatırılır (İş Kanunu md. 38). Personele nedeni bildirilir.
            </Alert>
          )}
          <Field label={kind === PayKind.Deduction ? "Nedeni" : "Not"} htmlFor="pay-note" optional={kind !== PayKind.Deduction}>
            <Textarea id="pay-note" rows={2} maxLength={200} required={kind === PayKind.Deduction} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {expense && <p className="text-[13px] text-muted">Gider kimsenin ücretine yazılmaz.</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{expense ? "Gideri ekle" : "Kalemi ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
