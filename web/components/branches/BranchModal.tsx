"use client";

import { useState } from "react";
import type { BranchDto } from "@/lib/types";
import { ApiClientError, createBranch, updateBranch } from "@/lib/api-client";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter } from "@/components/ui";

export default function BranchModal({ branch, onClose, onSaved }: {
  branch: BranchDto | null; // null = yeni şube
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Şube adı zorunlu.");
    setError(null);
    setSaving(true);
    try {
      const fields = { name: clean, address: address.trim() || null };
      if (branch) await updateBranch(branch.id, fields);
      else await createBranch({ ...fields, latitude: null, longitude: null });
      onSaved(branch ? `${clean} güncellendi.` : `${clean} eklendi. Yöneticisini Ekip sayfasından seçebilirsin.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={branch ? "Şubeyi düzenle" : "Şube ekle"}
      description={branch ? undefined : "Aylık ücret şube başına hesaplanır."}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Şube adı" htmlFor="branch-name">
            <Input id="branch-name" value={name} maxLength={150} data-autofocus placeholder="Örn: Moda" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Adres" htmlFor="branch-address" optional>
            <Input id="branch-address" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{branch ? "Kaydet" : "Şube ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
