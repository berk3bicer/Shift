"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ASSIGNABLE_ROLES, ROLE_LABELS, RoleType, type BranchDto, type MeResponse, type PositionDto, type StaffDto } from "@/lib/types";
import { changeStaffPosition, setStaffRate, updateStaffAccess, ApiClientError } from "@/lib/api-client";
import { formatInstantDate } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { canDecideFor, hasLeft, isOwner } from "@/lib/roles";
import { Alert, Button, Checkbox, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

export type MemberAction = "resend" | "deactivate" | "reactivate";

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

// Bir kişinin her şeyi tek pencerede: pozisyon, ücret, rol, şube ve hesap durumu.
// Ücret, rol ve şubeyi yalnız işletme sahibi değiştirir; yetkisi olmayan yalnız bilgiyi görür.
// Yeni ücret SONRAKİ hesaplara yansır, kapanmış bordro kayıtları donmuş kalır.
export default function MemberModal({
  member,
  me,
  branches,
  positions,
  busy,
  onAction,
  onClose,
  onSaved,
}: {
  member: StaffDto;
  me: MeResponse;
  branches: BranchDto[];
  positions: PositionDto[];
  busy: MemberAction | null;
  onAction: (action: MemberAction) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const canSetRate = isOwner(me.roles);
  const canEdit = canDecideFor(me, member);
  const canSetAccess = canSetRate && !member.roles.includes(RoleType.Owner);
  const currentRole = member.roles.length ? Math.min(...member.roles) : RoleType.Staff;

  const [positionId, setPositionId] = useState(member.positionId ?? "");
  const [rate, setRate] = useState(member.hourlyRateOverride != null ? String(member.hourlyRateOverride) : "");
  const [role, setRole] = useState<number>(currentRole);
  const [branchIds, setBranchIds] = useState<string[]>(member.branchIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = saving || busy !== null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = rate.trim();
    const newRate = trimmed === "" ? null : Number(trimmed.replace(",", "."));
    if (newRate != null && (!Number.isFinite(newRate) || newRate < 0)) return setError("Saat ücreti geçerli bir tutar olmalı.");
    const accessChanged = canSetAccess && (role !== currentRole || !sameSet(branchIds, member.branchIds));
    if (accessChanged && branchIds.length === 0) return setError("En az bir şube seç.");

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
      if (accessChanged) await updateStaffAccess(member.id, role, branchIds);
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
              {canEdit && (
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
              <Field label="Rol" htmlFor="member-role" hint={ASSIGNABLE_ROLES.find((r) => r.value === role)?.description}>
                <Select id="member-role" value={role} onChange={(e) => setRole(Number(e.target.value))}>
                  {ASSIGNABLE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </Select>
              </Field>
              {/* Tek şubede seçecek bir şey yok; yalnız kişi hiçbir şubede değilse gösterilir. */}
              {(branches.length > 1 || member.branchIds.length === 0) && (
                <fieldset>
                  <legend className="text-[13px] font-medium text-ink-soft">Şubeler</legend>
                  <div className="mt-1.5 space-y-1">
                    {branches.map((b) => (
                      <label key={b.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
                        <Checkbox
                          checked={branchIds.includes(b.id)}
                          onChange={(e) => setBranchIds((cur) => (e.target.checked ? [...cur, b.id] : cur.filter((id) => id !== b.id)))}
                        />
                        {b.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </>
          ) : (
            <Info label="Rol" value={ROLE_LABELS[currentRole] ?? "Personel"} />
          )}

          {member.kvkkAcceptedAt && <p className="text-xs text-muted">KVKK metnini onayladı: {formatInstantDate(member.kvkkAcceptedAt)}</p>}
        </ModalBody>

        {canEdit && (
          <ModalFooter>
            {member.isActive && member.id !== me.userId && (
              <Button type="button" variant="ghost" className="text-danger! hover:bg-danger-soft! sm:-ml-2 sm:mr-auto" loading={busy === "deactivate"} disabled={locked} onClick={() => onAction("deactivate")}>
                Pasifleştir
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
