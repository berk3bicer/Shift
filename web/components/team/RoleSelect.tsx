"use client";

import { openPermissions, permissionLabels } from "@/lib/permissions";
import { usePilot } from "@/components/shell/PilotContext";
import { isOwner } from "@/lib/roles";
import { ASSIGNABLE_ROLES, RoleType, type MeResponse, type RoleDto } from "@/lib/types";
import { Field, Select } from "@/components/ui";

export type RoleValue = { type: number; customId: string | null };

// Rol seçimi: hazır roller ve işletmenin kendi rolleri. Seçeneği tek olana (özel roldeki yalnız personel
// davet eder) alan hiç çıkmaz.
export default function RoleSelect({ id, me, roles, value, onChange }: {
  id: string;
  me: MeResponse;
  roles: RoleDto[];
  value: RoleValue;
  onChange: (value: RoleValue) => void;
}) {
  const pilot = usePilot();
  const ready = ASSIGNABLE_ROLES.filter((r) => isOwner(me.roles) || r.value === RoleType.Staff
    || (r.value === RoleType.AssistantManager && me.roles.includes("Manager")));
  if (ready.length + roles.length < 2) return null;

  const custom = roles.find((r) => r.id === value.customId);
  const hint = custom ? permissionLabels(openPermissions(custom.permissions, pilot)).join(", ") : ASSIGNABLE_ROLES.find((r) => r.value === value.type)?.description;
  const readyOptions = ready.map((r) => <option key={r.value} value={r.value}>{r.label}</option>);

  return (
    <Field label="Rol" htmlFor={id} hint={hint}>
      <Select
        id={id}
        value={value.customId ?? value.type}
        onChange={(e) => {
          const picked = roles.find((r) => r.id === e.target.value);
          onChange(picked ? { type: RoleType.Custom, customId: picked.id } : { type: Number(e.target.value), customId: null });
        }}
      >
        {roles.length === 0 ? readyOptions : (
          <>
            <optgroup label="Hazır roller">{readyOptions}</optgroup>
            <optgroup label="Kendi rollerin">{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
          </>
        )}
      </Select>
    </Field>
  );
}
