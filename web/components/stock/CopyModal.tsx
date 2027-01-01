"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, copyStock } from "@/lib/api-client";
import type { BranchDto } from "@/lib/types";
import { Alert, Button, Field, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

export default function CopyModal({ branch, others, onClose, onSaved }: {
  branch: BranchDto;
  others: BranchDto[];
  onClose: () => void;
  onSaved: (added: number) => void;
}) {
  const [from, setFrom] = useState(others[0].id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onSaved(await copyStock(from, branch.id));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Liste alınamadı. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Başka şubeden al" description={`Ürünler, sınırları ve tedarikçileri ${branch.name} şubesine eklenir. Eldeki miktarlar gelmez.`} dismissible={!saving} onClose={onClose}>
      <form onSubmit={submit} className="contents">
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Hangi şubeden" htmlFor="stock-copy" hint="Burada aynı adla olanlar değişmez.">
            <Select id="stock-copy" value={from} onChange={(e) => setFrom(e.target.value)}>
              {others.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Listeyi al</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
