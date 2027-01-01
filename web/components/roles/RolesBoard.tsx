"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, KeyRound, Plus } from "lucide-react";
import { openPermissions, permissionLabels } from "@/lib/permissions";
import { usePilot } from "@/components/shell/PilotContext";
import { hasLeft } from "@/lib/roles";
import { ASSIGNABLE_ROLES, type RoleDto, type StaffDto } from "@/lib/types";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import RoleModal from "./RoleModal";

// İşletmenin kendi rolleri ve hazır roller. Yalnız sahip açar.
export default function RolesBoard({ roles, staff }: { roles: RoleDto[]; staff: StaffDto[] }) {
  const router = useRouter();
  const pilot = usePilot();
  const [open, setOpen] = useState<RoleDto | "new" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const peopleOf = (role: RoleDto) => staff.filter((m) => m.customRoleId === role.id && !hasLeft(m)).map((m) => m.fullName);
  const addButton = <Button type="button" leftIcon={<Plus />} onClick={() => setOpen("new")}>Rol ekle</Button>;

  return (
    <>
      <PageHeader
        keepDescription
        title="Roller"
        description="Kendi rolünü kur, neleri yapabileceğini seç. Kişiye rolünü Ekip sayfasında verirsin."
        actions={roles.length > 0 ? addButton : undefined}
      />
      {saved && <Alert tone="success" className="mb-4" onDismiss={() => setSaved(null)}>{saved}</Alert>}

      {roles.length === 0 ? (
        <EmptyState
          bordered
          icon={<KeyRound />}
          title="Henüz kendi rolün yok"
          description="Hazır roller işine uymuyorsa kendi rolünü kur. Örneğin yalnız çizelgeyi yapan bir vardiya amiri."
          action={addButton}
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {roles.map((r) => {
              const people = peopleOf(r);
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpen(r)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-subtle">
                    <span className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-6">
                      <span className="block min-w-0">
                        <span className="block text-sm font-medium text-ink wrap-anywhere">{r.name}</span>
                        <span className="block text-[13px] text-muted">{people.length > 0 ? people.join(", ") : "Bu rolde kimse yok"}</span>
                      </span>
                      <span className="block text-[13px] text-ink-soft max-md:mt-1">{permissionLabels(openPermissions(r.permissions, pilot)).join(", ")}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <section className="mt-8">
        <h2 className="text-heading text-ink">Hazır roller</h2>
        <p className="mt-0.5 text-[13px] text-muted">Değiştirilemez. Rol eklerken birinin kopyasıyla başlayabilirsin.</p>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          {ASSIGNABLE_ROLES.map((r) => (
            <div key={r.value} className="py-2.5 text-[13px] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6 md:px-5">
              <dt className="font-medium text-ink">{r.label}</dt>
              <dd className="text-ink-soft">{r.description}</dd>
            </div>
          ))}
        </dl>
      </section>

      {open && (
        <RoleModal
          role={open === "new" ? null : open}
          roles={roles}
          people={open === "new" ? [] : peopleOf(open)}
          onClose={() => setOpen(null)}
          onSaved={(text) => {
            setSaved(text);
            setOpen(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
