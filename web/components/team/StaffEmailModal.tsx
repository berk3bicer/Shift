"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, setStaffEmail } from "@/lib/api-client";
import type { StaffDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter } from "@/components/ui";

// Hesabı açılmamış kişinin e-postasını ekler ya da düzeltir; kaydedince davet gider.
export default function StaffEmailModal({ member, onClose, onSaved }: {
  member: StaffDto;
  onClose: () => void;
  onSaved: (email: string) => void;
}) {
  const [email, setEmail] = useState(member.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const address = email.trim();
    if (!address) return setError("E-posta yaz.");
    setSaving(true);
    setError(null);
    try {
      await setStaffEmail(member.id, address);
      onSaved(address);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "E-posta kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title={member.email ? "E-postayı değiştir" : "E-posta ekle"} description={member.fullName} onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="E-posta" htmlFor="staff-email">
            <Input id="staff-email" type="email" required data-autofocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Davet gönder</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
