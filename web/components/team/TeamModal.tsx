"use client";

import { useState } from "react";
import { RoleType, type BranchDto, type MeResponse, type PositionDto, type RoleDto } from "@/lib/types";
import { createStaff, createPosition, ApiClientError } from "@/lib/api-client";
import BranchAccess, { type BranchAccessValue } from "./BranchAccess";
import PayAccess from "./PayAccess";
import RoleSelect, { type RoleValue } from "./RoleSelect";
import { isOwner } from "@/lib/roles";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Pozisyon dropdown'unda "yeni yaz" moduna geçiren sentinel değer (gerçek bir id değil).
const NEW_POSITION = "__new__";

// Personel DAVET formu. Şifre alanı YOK — personel davet linkiyle kendi kurar.
// Personel dışındaki rolleri ve "bütün şubeler" yetkisini sahip verir; yönetici kıdemli de davet edebilir (kural sunucuda).
export default function TeamModal({
  branches,
  positions,
  roles,
  me,
  branchId,
  onClose,
  onInvited,
}: {
  branches: BranchDto[];
  positions: PositionDto[];
  roles: RoleDto[];
  me: MeResponse;
  branchId: string | null; // menüde seçili şube, işaretli açılır
  onClose: () => void;
  onInvited: (email: string) => void;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleValue>({ type: RoleType.Staff, customId: null });
  const [access, setAccess] = useState<BranchAccessValue>({ all: false, ids: [branchId ?? branches[0]?.id].filter((id) => id != null) });
  const [payHidden, setPayHidden] = useState(false);
  const [positionId, setPositionId] = useState(""); // "" = pozisyon yok; NEW_POSITION = yeni yaz
  const [newPositionName, setNewPositionName] = useState(""); // sadece NEW_POSITION modunda
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const name = fullName.trim();
    if (!name) { setError("Ad soyad zorunludur."); return; }
    if (name.length > 200) { setError("Ad soyad en fazla 200 karakter olabilir."); return; }
    if (!email.trim()) { setError("E-posta zorunludur."); return; }
    if (!access.all && access.ids.length === 0) { setError("En az bir şube seç."); return; }

    setSaving(true);
    try {
      // Pozisyonu çöz. Yeni yazıldıysa iki adımlı: ÖNCE createPosition → {positionId} al,
      // SONRA o id ile createStaff. createPosition patlarsa aşağıdaki await fırlatır,
      // catch'e düşer, createStaff'a HİÇ gidilmez (yarım pozisyon kalsa da davet gitmez).
      let finalPositionId: string | null;
      if (positionId === NEW_POSITION) {
        const newName = newPositionName.trim(); // whitespace-only da boş sayılır
        if (!newName) {
          finalPositionId = null; // boş → pozisyonsuz davet (bugünkü gibi geçerli)
        } else {
          const { positionId: createdId } = await createPosition({
            name: newName,
            colorCode: null,
            hourlyRate: null,
          });
          finalPositionId = createdId;
        }
      } else {
        // Mevcut pozisyon seçildi (veya "" → pozisyonsuz). Tek adım, eskisi gibi.
        finalPositionId = positionId || null;
      }

      await createStaff({
        fullName: name,
        email: email.trim(),
        role: role.type,
        customRoleId: role.customId,
        branchIds: access.ids,
        allBranches: access.all,
        payHidden: role.type === RoleType.Manager && payHidden,
        positionId: finalPositionId,
      });
      onInvited(email.trim());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Davet gönderilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Personel davet et"
      description="Davet e-postası gönderilir; personel şifresini kendi kurar."
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Ad soyad" htmlFor="team-name">
            <Input
              id="team-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={200}
              placeholder="Örn: Ayşe Yılmaz"
            />
          </Field>

          <Field label="E-posta" htmlFor="team-email">
            <Input
              id="team-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ornek@isletme.com"
            />
          </Field>

          <RoleSelect id="team-role" me={me} roles={roles} value={role} onChange={setRole} />

          {/* Tek şubede seçecek bir şey yok. */}
          {branches.length > 1 && <BranchAccess branches={branches} value={access} canGrantAll={isOwner(me.roles)} onChange={setAccess} />}
          {role.type === RoleType.Manager && <PayAccess hidden={payHidden} onChange={setPayHidden} />}

          <Field label="Pozisyon" htmlFor="team-position" optional>
            <Select id="team-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="">Belirtilmedi</option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
              <option value={NEW_POSITION}>Yeni pozisyon ekle…</option>
            </Select>
            {positionId === NEW_POSITION && (
              <Input
                type="text"
                aria-label="Yeni pozisyon adı"
                value={newPositionName}
                onChange={(e) => setNewPositionName(e.target.value)}
                maxLength={100}
                autoFocus
                placeholder="Örn: Vitrin sorumlusu"
                className="mt-2"
              />
            )}
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            Davet gönder
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
