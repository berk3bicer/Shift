"use client";

import { useState } from "react";
import { ApiClientError, deleteRole, saveRole } from "@/lib/api-client";
import { openPermissions, PERMISSION_GROUPS, ROLE_PERMISSIONS, togglePermission } from "@/lib/permissions";
import { usePilot } from "@/components/shell/PilotContext";
import { ASSIGNABLE_ROLES, type RoleDto } from "@/lib/types";
import { Alert, Button, Checkbox, Field, Input, Modal, ModalBody, ModalFooter, Select, useConfirm } from "@/components/ui";

export default function RoleModal({ role, roles, people, onClose, onSaved }: {
  role: RoleDto | null; // null = yeni rol
  roles: RoleDto[];
  people: string[]; // bu rolü taşıyanlar
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { confirm, confirmDialog } = useConfirm();
  const pilot = usePilot();
  const groups = PERMISSION_GROUPS.map((g) => ({ ...g, label: pilot && g.label === "Finans" ? "Ay sonu" : g.label, items: g.items.filter((i) => openPermissions(i.value, pilot) !== 0) })).filter((g) => g.items.length > 0);
  const [name, setName] = useState(role?.name ?? "");
  const [permissions, setPermissions] = useState(role?.permissions ?? 0);
  const [underManager, setUnderManager] = useState(role?.underManager ?? true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);

  async function run(kind: "save" | "delete", work: () => Promise<void>, done: string) {
    setError(null);
    setBusy(kind);
    try {
      await work();
      onSaved(done);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
      setBusy(null);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Rolün adını yaz.");
    if (permissions === 0) return setError("En az bir iş seç. Hiçbirini açmayacaksan Personel rolü yeter.");
    run("save", () => saveRole(role?.id ?? null, { name: clean, permissions, underManager }),
      role ? `${clean} güncellendi.` : `${clean} eklendi. Ekip sayfasında kişiye tıklayıp bu rolü verebilirsin.`);
  }

  async function onDelete() {
    if (!role) return;
    const ok = await confirm({ title: `${role.name} silinsin mi?`, description: "Bu rolü taşıyan kimse yok, ekip etkilenmez.", confirmLabel: "Rolü sil", tone: "danger" });
    if (ok) run("delete", () => deleteRole(role.id), `${role.name} silindi.`);
  }

  function startFrom(value: string) {
    const own = roles.find((r) => r.id === value);
    setPermissions(openPermissions(own?.permissions ?? ROLE_PERMISSIONS[Number(value)] ?? 0, pilot));
  }

  return (
    <Modal
      size="xl"
      title={role ? "Rolü düzenle" : "Rol ekle"}
      description={people.length > 0 ? `Değişiklik bu roldekilerde hemen geçerli olur: ${people.join(", ")}` : undefined}
      onClose={onClose}
      dismissible={busy === null}
    >
      {confirmDialog}
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className={role ? undefined : "grid gap-4 sm:grid-cols-2"}>
            <Field label="Rolün adı" htmlFor="role-name">
              <Input id="role-name" value={name} maxLength={40} data-autofocus placeholder="Örn: Vardiya amiri" onChange={(e) => setName(e.target.value)} />
            </Field>
            {!role && (
              <Field label="Şununla başla" htmlFor="role-from">
                <Select id="role-from" defaultValue="" onChange={(e) => startFrom(e.target.value)}>
                  <option value="">Hiçbiri seçili değil</option>
                  {ASSIGNABLE_ROLES.filter((r) => ROLE_PERMISSIONS[r.value]).map((r) => <option key={r.value} value={r.value}>{r.label} rolünün kopyası</option>)}
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name} rolünün kopyası</option>)}
                </Select>
              </Field>
            )}
          </div>

          {groups.map((group) => (
            <fieldset key={group.label}>
              <legend className="text-[13px] font-medium text-ink-soft">{group.label}</legend>
              <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
                {group.items.map((item) => (
                  <label key={item.value} className="flex cursor-pointer items-start gap-2.5 py-2">
                    <Checkbox
                      className="mt-px"
                      checked={(permissions & item.value) !== 0}
                      onChange={(e) => setPermissions(togglePermission(permissions, item, e.target.checked))}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm text-ink">{item.label}</span>
                      <span className="block text-[13px] text-muted">{item.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}

          <fieldset>
            <legend className="text-[13px] font-medium text-ink-soft">Bu roldekilere kim karar verir?</legend>
            <label className="mt-1 flex cursor-pointer items-start gap-2.5 py-2">
              <Checkbox className="mt-px" checked={underManager} onChange={(e) => setUnderManager(e.target.checked)} />
              <span>
                <span className="block text-sm text-ink">Şube yöneticisi de karar versin</span>
                <span className="block text-[13px] text-muted">
                  {underManager ? "İznini ve puantajını sen ya da şubenin yöneticisi onaylar." : "İznini ve puantajını yalnız sen onaylarsın."}
                </span>
              </span>
            </label>
          </fieldset>

          <p className="text-[13px] text-muted">
            Ana sayfa, vardiya defteri ve listeleri doldurma her rolde açıktır. Yalnız kendi şubesini görür.
            Şubeler, roller, {!pilot && "ücret belirleme, bordro kapatma, istenen belge listesi, "}abonelik ve giriş-çıkış dışındaki ayarlar yalnız sende kalır.
          </p>
        </ModalBody>
        <ModalFooter>
          {role && people.length === 0 && (
            <Button type="button" variant="ghost" className="text-danger! hover:bg-danger-soft! sm:-ml-2 sm:mr-auto" loading={busy === "delete"} disabled={busy !== null} onClick={onDelete}>
              Rolü sil
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy !== null}>Vazgeç</Button>
          <Button type="submit" loading={busy === "save"} disabled={busy !== null}>{role ? "Kaydet" : "Rol ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
