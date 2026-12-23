"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleNameOf, RoleType, type BranchDto, type MeResponse, type PositionDto, type RoleDto, type StaffDto } from "@/lib/types";
import { changeStaffPosition, setStaffRate, updateStaffAccess, ApiClientError } from "@/lib/api-client";
import { formatInstantDate } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { hasLeft, isOwner } from "@/lib/roles";
import BranchAccess, { type BranchAccessValue } from "./BranchAccess";
import PayAccess from "./PayAccess";
import RoleSelect, { type RoleValue } from "./RoleSelect";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

export type MemberAction = "resend" | "deactivate" | "reactivate" | "erase";

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

// Bir kişinin her şeyi tek pencerede: pozisyon, ücret, rol, şube ve hesap durumu.
// Ücret, rol ve şubeyi yalnız işletme sahibi değiştirir; yetkisi olmayan yalnız bilgiyi görür.
// Yeni ücret SONRAKİ hesaplara yansır, kapanmış bordro kayıtları donmuş kalır.
export default function MemberModal({
  member,
  me,
  branches,
  positions,
  roles,
  busy,
  onAction,
  onClose,
  onSaved,
}: {
  member: StaffDto;
  me: MeResponse;
  branches: BranchDto[];
  positions: PositionDto[];
  roles: RoleDto[];
  busy: MemberAction | null;
  onAction: (action: MemberAction) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const canSetRate = isOwner(me.roles);
  const canEdit = member.canDecide;
  // Başka şubede de çalışan kişinin hesabını sahip kapatıp açar (yönetici yalnız kendi şubelerini görür).
  const canClose = canSetRate || (!member.allBranches && member.branchIds.every((id) => branches.some((b) => b.id === id)));
  const canSetAccess = canSetRate && !member.roles.includes(RoleType.Owner);
  const currentRole = member.roles.length ? Math.min(...member.roles) : RoleType.Staff;

  const [positionId, setPositionId] = useState(member.positionId ?? "");
  const [rate, setRate] = useState(member.hourlyRateOverride != null ? String(member.hourlyRateOverride) : "");
  const [role, setRole] = useState<RoleValue>({ type: currentRole, customId: member.customRoleId });
  const [access, setAccess] = useState<BranchAccessValue>({ all: member.allBranches, ids: member.branchIds });
  const [payHidden, setPayHidden] = useState(member.payHidden);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = saving || busy !== null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = rate.trim();
    const newRate = trimmed === "" ? null : Number(trimmed.replace(",", "."));
    if (newRate != null && (!Number.isFinite(newRate) || newRate < 0)) return setError("Saat ücreti geçerli bir tutar olmalı.");
    const accessChanged = canSetAccess && (role.type !== currentRole || role.customId !== member.customRoleId || (role.type === RoleType.Manager && payHidden !== member.payHidden) || access.all !== member.allBranches || (!access.all && !sameSet(access.ids, member.branchIds)));
    if (accessChanged && !access.all && access.ids.length === 0) return setError("En az bir şube seç.");

    setSaving(true);
    let partlySaved = false;
    try {
      if (positionId !== (member.positionId ?? "")) {
        await changeStaffPosition(member.id, positionId || null);
        partlySaved = true;
      }
      if (canSetRate && newRate !== member.hourlyRateOverride) {
        await setStaffRate(member.id, newRate);
        partlySaved = true;
      }
      if (accessChanged) await updateStaffAccess(member.id, {
        role: role.type, customRoleId: role.customId, branchIds: access.ids, allBranches: access.all, payHidden: role.type === RoleType.Manager && payHidden,
      });
      onSaved();
    } catch (err) {
      // Bir kısmı kaydedildiyse liste eski kalmasın; tekrar Kaydet yalnız kalanı gönderir.
      if (partlySaved) router.refresh();
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  const selected = positions.find((p) => p.id === positionId);
  const rateHint = selected?.hourlyRate != null
    ? `Boşsa pozisyonun ücreti: ${formatMoney(selected.hourlyRate)} / saat`
    : "Boşsa pozisyonun ücreti geçerli; bu pozisyonda ücret tanımlı değil.";

  // Yönetici kişinin saat ücretini değiştiremez → ücreti farklı pozisyonlar kapalı (API de reddeder).
  // Kişiye özel ücreti olan kişide pozisyon ücreti kullanılmaz, seçim serbesttir.
  const homeRate = positions.find((p) => p.id === member.positionId)?.hourlyRate ?? null;
  const rateLocked = (positionRate: number | null) => !canSetRate && member.hourlyRateOverride == null && positionRate !== homeRate;
  const anyLocked = !canSetRate && positions.some((p) => p.isActive && rateLocked(p.hourlyRate ?? null));
  const options = positions.filter((p) => p.isActive || p.id === member.positionId);

  const status = hasLeft(member)
    ? { text: "Pasif, panele giremez.", label: "Yeniden aç", action: "reactivate" as const }
    : !member.isActive
      ? { text: "Hesabını henüz açmadı.", label: "Daveti yeniden gönder", action: "resend" as const }
      : null;

  return (
    <Modal title={member.fullName} description={member.email} onClose={onClose} dismissible={!locked}>
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {status && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-warning-soft py-2 pl-3.5 pr-2 text-sm text-warning-ink">
              {status.text}
              {canEdit && (canClose || status.action !== "reactivate") && (
                <Button type="button" variant="secondary" size="sm" loading={busy === status.action} disabled={locked} onClick={() => onAction(status.action)}>
                  {status.label}
                </Button>
              )}
            </div>
          )}

          {canEdit ? (
            <Field label="Pozisyon" htmlFor="member-position" hint={anyLocked ? "Saat ücreti farklı pozisyona yalnızca işletme sahibi geçirebilir." : undefined}>
              <Select id="member-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
                <option value="" disabled={member.positionId != null && rateLocked(null)}>Pozisyon yok</option>
                {options.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.id !== member.positionId && rateLocked(p.hourlyRate ?? null)}>{p.name}{p.isActive ? "" : " (kaldırıldı)"}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <Info label="Pozisyon" value={member.positionName ?? "Pozisyon yok"} />
          )}

          {canEdit && canSetRate && (
            <Field label="Kişiye özel saat ücreti (₺)" htmlFor="member-rate" optional hint={rateHint}>
              <Input id="member-rate" type="number" min={0} step={0.01} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
          )}

          {canSetAccess ? (
            <>
              <RoleSelect id="member-role" me={me} roles={roles} value={role} onChange={setRole} />
              {/* Tek şubede seçecek bir şey yok; yalnız kişi hiçbir şubede değilse gösterilir. */}
              {(branches.length > 1 || member.branchIds.length === 0) && (
                <BranchAccess branches={branches} value={access} canGrantAll={branches.length > 1} onChange={setAccess} />
              )}
              {role.type === RoleType.Manager && <PayAccess hidden={payHidden} onChange={setPayHidden} />}
            </>
          ) : (
            <Info label="Rol" value={roleNameOf(member)} />
          )}

          {canEdit && !canClose && <p className="text-[13px] text-muted">Başka bir şubede de çalışıyor. Hesabını yalnız işletme sahibi kapatıp açabilir.</p>}
          {member.kvkkAcceptedAt && <p className="text-xs text-muted">KVKK metnini okudu: {formatInstantDate(member.kvkkAcceptedAt)}</p>}
        </ModalBody>

        {canEdit && (
          <ModalFooter>
            {member.isActive && canClose && member.id !== me.userId && (
              <Button type="button" variant="ghost" className="text-danger! hover:bg-danger-soft! sm:-ml-2 sm:mr-auto" loading={busy === "deactivate"} disabled={locked} onClick={() => onAction("deactivate")}>
                Pasifleştir
              </Button>
            )}
            {!member.isActive && canSetRate && (
              <Button type="button" variant="ghost" className="text-danger! hover:bg-danger-soft! sm:-ml-2 sm:mr-auto" loading={busy === "erase"} disabled={locked} onClick={() => onAction("erase")}>
                {hasLeft(member) ? "Bilgilerini sil" : "Daveti sil"}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose} disabled={locked}>Vazgeç</Button>
            <Button type="submit" loading={saving} disabled={locked}>Kaydet</Button>
          </ModalFooter>
        )}
      </form>
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-ink-soft">{label}</p>
      <p className="mt-0.5 text-sm text-ink">{value}</p>
    </div>
  );
}
