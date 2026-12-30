"use client";

import { useState } from "react";
import { RoleType, type BranchDto, type MeResponse, type PositionDto, type RoleDto } from "@/lib/types";
import { createStaff, createPosition, ApiClientError } from "@/lib/api-client";
import BranchAccess, { type BranchAccessValue } from "./BranchAccess";
import PayAccess from "./PayAccess";
import RoleSelect, { type RoleValue } from "./RoleSelect";
import { isOwner } from "@/lib/roles";
import { MARKETING_URL } from "@/lib/config";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Pozisyon dropdown'unda "yeni yaz" moduna geçiren sentinel değer (gerçek bir id değil).
const NEW_POSITION = "__new__";

// Kişi ekleme formu. Şifre alanı YOK — kişi davet bağlantısı ya da kodla kendi kurar.
// E-posta boşsa kişi davetsiz eklenir ve pencere kod seçeneğiyle açık kalır.
// Personel dışındaki rolleri ve "bütün şubeler" yetkisini sahip verir; yönetici kıdemli de davet edebilir (kural sunucuda).
export default function TeamModal({
  branches,
  positions,
  roles,
  me,
  branchId,
  onClose,
  onInvited,
  onAdded,
  onShowCode,
}: {
  branches: BranchDto[];
  positions: PositionDto[];
  roles: RoleDto[];
  me: MeResponse;
  branchId: string | null; // menüde seçili şube, işaretli açılır
  onClose: () => void;
  onInvited: (email: string) => void;
  onAdded: () => void; // davetsiz eklendi: liste tazelenir, pencere açık kalır
  onShowCode: (person: { id: string; fullName: string }) => void;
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
  const [added, setAdded] = useState<{ id: string; fullName: string } | null>(null); // davetsiz eklenen kişi
  const address = email.trim();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const name = fullName.trim();
    if (!name) { setError("Ad soyad zorunludur."); return; }
    if (name.length > 200) { setError("Ad soyad en fazla 200 karakter olabilir."); return; }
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
          finalPositionId = null; // boş → pozisyonsuz ekleme geçerli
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

      const { userId } = await createStaff({
        fullName: name,
        email: address || null,
        role: role.type,
        customRoleId: role.customId,
        branchIds: access.ids,
        allBranches: access.all,
        payHidden: role.type === RoleType.Manager && payHidden,
        positionId: finalPositionId,
      });
      if (address) onInvited(address);
      else {
        setAdded({ id: userId, fullName: name });
        onAdded();
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : address ? "Davet gönderilemedi." : "Kişi eklenemedi.");
    } finally {
      setSaving(false);
    }
  }

  if (added) {
    return (
      // Ayrı anahtar: yeni pencere açılır, odak ilk seçeneğe gider.
      <Modal key="sonuc" title={`${added.fullName} eklendi.`} description="Yanındaysa kodu göster, hesabını kendi telefonunda açsın." onClose={onClose}>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Şimdi değil</Button>
          <Button type="button" data-autofocus onClick={() => onShowCode(added)}>Davet kodu göster</Button>
        </ModalFooter>
      </Modal>
    );
  }

  return (
    <Modal
      title="Kişi ekle"
      description="E-posta yazarsan davet gider, yazmazsan sonra davet edebilirsin."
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

          <Field
            label="E-posta"
            htmlFor="team-email"
            optional
            hint={address ? undefined : "E-postasız kişi panele giremez, bildirim almaz. Çizelgeye yazılır, saatini sen girersin."}
          >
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

          <p className="text-xs text-muted">
            Bilgisini girdiğin kişiyi KVKK gereği senin bilgilendirmen gerekir.{" "}
            <a href={`${MARKETING_URL}/isletmeler-icin-aydinlatma`} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
              Hazır taslağı aç
            </a>
          </p>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            {address ? "Davet gönder" : "Kişiyi ekle"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
