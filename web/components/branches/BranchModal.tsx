"use client";

import { useState } from "react";
import type { BranchDto } from "@/lib/types";
import { useRouter } from "next/navigation";
import { ApiClientError, createBranch, deleteBranch, updateBranch } from "@/lib/api-client";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, useConfirm } from "@/components/ui";

export default function BranchModal({ branch, canDelete, onClose, onSaved }: {
  branch: BranchDto | null; // null = yeni şube
  canDelete: boolean; // tek şube silinmez
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();

  async function remove(b: BranchDto) {
    const ok = await confirm({
      title: `${b.name} silinsin mi?`,
      description: "Yalnız hiç kaydı olmayan şube silinir ve geri alınamaz.",
      confirmLabel: "Şubeyi sil",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setSaving(true);
    try {
      await deleteBranch(b.id);
      onSaved(`${b.name} silindi.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Silinemedi. Tekrar dene.");
      setSaving(false);
      router.refresh();
    }
  }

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
    <>
    {confirmDialog}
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
          {branch && canDelete && (
            <Button type="button" variant="ghost" className="sm:-ml-2 sm:mr-auto" disabled={saving} onClick={() => void remove(branch)}>
              Şubeyi sil
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{branch ? "Kaydet" : "Şube ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
    </>
  );
}
