"use client";

import { useState } from "react";
import type { BranchDto, StaffDto } from "@/lib/types";
import { ASSIGNABLE_ROLES, RoleType } from "@/lib/types";
import { updateStaffAccess, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Checkbox, Field, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Kişinin rolü ve şubeleri (yalnız işletme sahibi). Yönetici ve kıdemli yalnız burada
// seçilen şubelerde yetkilidir.
export default function AccessModal({
  member,
  branches,
  onClose,
  onSaved,
}: {
  member: StaffDto;
  branches: BranchDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [role, setRole] = useState<number>(member.roles.length ? Math.min(...member.roles) : RoleType.Staff);
  const [selected, setSelected] = useState<string[]>(member.branchIds);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0) {
      setError("En az bir şube seç.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await updateStaffAccess(member.id, role, selected);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`${member.fullName}: rol ve şube`}
      description="Kişi yalnız seçtiğin şubelerde yetkili olur."
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Rol" htmlFor="access-role" hint={ASSIGNABLE_ROLES.find((r) => r.value === role)?.description}>
            <Select id="access-role" value={role} onChange={(e) => setRole(Number(e.target.value))}>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
          </Field>
          <fieldset>
            <legend className="text-[13px] font-medium text-ink-soft">Şubeler</legend>
            <div className="mt-1.5 space-y-1">
              {branches.map((b) => (
                <label key={b.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <Checkbox
                    checked={selected.includes(b.id)}
                    onChange={(e) =>
                      setSelected((cur) => (e.target.checked ? [...cur, b.id] : cur.filter((id) => id !== b.id)))
                    }
                  />
                  {b.name}
                </label>
              ))}
            </div>
          </fieldset>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
