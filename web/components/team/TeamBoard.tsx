"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BranchDto, MeResponse, PositionDto, StaffDto } from "@/lib/types";
import { ROLE_LABELS, RoleType } from "@/lib/types";
import { resendInvite, deactivateStaff, reactivateStaff, ApiClientError } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { canDecideFor, isOwner } from "@/lib/roles";
import { Users, UserPlus, ClipboardPaste, MailPlus, UserX, UserCheck, BriefcaseBusiness, ShieldCheck } from "lucide-react";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  SegmentedControl,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useConfirm,
} from "@/components/ui";
import TeamModal from "./TeamModal";
import BulkInviteModal from "./BulkInviteModal";
import PositionChangeModal from "./PositionChangeModal";
import AccessModal from "./AccessModal";
import PositionsPanel from "./PositionsPanel";

type Feedback = { type: "success" | "error"; text: string } | null;
type Filter = "all" | "active" | "pending";

// Personel rol etiketleri (number[] → TR). Genelde tek rol; yine de hepsini birleştir.
function roleLabel(roles: number[]): string {
  const labels = roles.map((r) => ROLE_LABELS[r] ?? "—").filter(Boolean);
  return labels.length ? labels.join(", ") : "—";
}

export default function TeamBoard({
  staff,
  branches,
  positions,
  me,
  openList,
}: {
  openList: boolean; // Başlangıç kartından gelince toplu davet açık başlar
  me: MeResponse;
  staff: StaffDto[];
  branches: BranchDto[];
  positions: PositionDto[];
}) {
  const router = useRouter();
  const canSetRate = isOwner(me.roles); // saat ücreti, rol ve şube yalnız işletme sahibinde
  const { confirm, confirmDialog } = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(openList);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [changing, setChanging] = useState<StaffDto | null>(null);
  const [access, setAccess] = useState<StaffDto | null>(null);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const branchesOf = (m: StaffDto) =>
    m.roles.includes(RoleType.Owner) ? "Tüm şubeler" : m.branchIds.map((id) => branchName.get(id)).filter(Boolean).join(", ");

  const activeCount = staff.filter((s) => s.isActive).length;
  const needle = query.trim().toLocaleLowerCase("tr-TR");
  const visible = staff.filter(
    (s) =>
      (filter === "all" || (filter === "active" ? s.isActive : !s.isActive)) &&
      `${s.fullName} ${s.email} ${s.positionName ?? ""}`.toLocaleLowerCase("tr-TR").includes(needle),
  );

  function onInvited(email: string) {
    setModalOpen(false);
    setFeedback({ type: "success", text: `Davet gönderildi, ${email} adresine e-posta yollandı.` });
    router.refresh();
  }

  function closeBulk() {
    setBulkOpen(false);
    if (openList) router.replace("/ekip"); // yenileyince pencere tekrar açılmasın
  }

  function onListSent(invited: number, mailFailed: string[], allDone: boolean) {
    setFeedback(
      mailFailed.length > 0
        ? { type: "error", text: `${mailFailed.join(", ")} eklendi ama davet e-postası gitmedi. Satırından yeniden gönder.` }
        : { type: "success", text: `${invited} kişiye davet e-postası gönderildi.` },
    );
    if (allDone) closeBulk();
    router.refresh();
  }

  async function onResend(member: StaffDto) {
    setFeedback(null);
    setPendingId(member.id);
    try {
      await resendInvite(member.id);
      setFeedback({ type: "success", text: `Davet ${member.email} adresine yeniden gönderildi.` });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof ApiClientError ? err.message : "İşlem başarısız." });
    } finally {
      setPendingId(null);
    }
  }

  async function onDeactivate(member: StaffDto) {
    const ok = await confirm({
      title: `${member.fullName} pasifleştirilsin mi?`,
      description: "Kişinin panele erişimi kapanır. Kayıt silinmez.",
      confirmLabel: "Pasifleştir",
      tone: "danger",
    });
    if (!ok) return;
    setFeedback(null);
    setPendingId(member.id);
    try {
      await deactivateStaff(member.id);
      setFeedback({ type: "success", text: `${member.fullName} pasifleştirildi.` });
      router.refresh();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof ApiClientError ? err.message : "İşlem başarısız." });
    } finally {
      setPendingId(null);
    }
  }

  async function onReactivate(member: StaffDto) {
    setFeedback(null);
    setPendingId(member.id);
    try {
      await reactivateStaff(member.id);
      setFeedback({ type: "success", text: `${member.fullName} yeniden aktifleştirildi.` });
      router.refresh();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof ApiClientError ? err.message : "İşlem başarısız." });
    } finally {
      setPendingId(null);
    }
  }

  const inviteButton = (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" leftIcon={<ClipboardPaste />} onClick={() => setBulkOpen(true)}>
        Listeden davet et
      </Button>
      <Button type="button" leftIcon={<UserPlus />} onClick={() => setModalOpen(true)}>
        Personel davet et
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Ekip"
        description={canSetRate ? "Personeli davet et; rol, şube, pozisyon ve ücretini düzenle." : "Personeli davet et, pozisyonunu düzenle, pasifleştir ya da yeniden aç."}
        actions={staff.length > 0 ? inviteButton : undefined}
      >
        {staff.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl<Filter>
            label="Durum filtresi"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Tümü", count: staff.length },
              { value: "active", label: "Aktif", count: activeCount },
              { value: "pending", label: "Beklemede / Pasif", count: staff.length - activeCount },
            ]}
          />
            <Input
              type="search"
              aria-label="Personel ara"
              placeholder="İsim, e-posta ya da pozisyon ara"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sm:w-72!"
            />
          </div>
        )}
      </PageHeader>

      <div className="space-y-6">
        {feedback && (
          <Alert
            tone={feedback.type === "error" ? "danger" : "success"}
            onDismiss={() => setFeedback(null)}
          >
            {feedback.text}
          </Alert>
        )}

        {staff.length === 0 ? (
          <EmptyState
            bordered
            icon={<Users />}
            title="Henüz personel yok"
            description="İlk personeli davet ederek başla."
            action={inviteButton}
          />
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH className="hidden sm:table-cell">Rol ve pozisyon</TH>
                  <TH className="hidden sm:table-cell">Durum</TH>
                  <TH align="right">
                    <span className="sr-only">Eylemler</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {visible.map((member) => {
                  const busy = pendingId === member.id;
                  return (
                    <TR key={member.id} className={busy ? "opacity-60" : undefined}>
                      <TD>
                        <div className="flex max-w-[13rem] items-center gap-3 sm:max-w-none">
                          <Avatar name={member.fullName} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{member.fullName}</p>
                            <p className="truncate text-xs text-muted">{member.email}</p>
                            {/* Telefonda rol ve durum sütunları gizli; burada gösterilir. */}
                            <p className="text-xs text-muted sm:hidden">
                              {roleLabel(member.roles)}
                              {!member.isActive && <span className="text-warning-ink">, beklemede</span>}
                            </p>
                          </div>
                        </div>
                      </TD>
                      <TD className="hidden sm:table-cell">
                        <p className="text-ink-soft">{roleLabel(member.roles)}</p>
                        {branches.length > 1 && <p className="text-xs text-muted">{branchesOf(member)}</p>}
                        <p className="text-xs text-muted">
                          {member.positionName ?? "Pozisyon yok"}
                          {member.hourlyRateOverride != null && (
                            <span className="tabular-nums"> · Özel ücret {formatMoney(member.hourlyRateOverride)}</span>
                          )}
                        </p>
                      </TD>
                      <TD className="hidden sm:table-cell">
                        {member.isActive ? (
                          <Badge tone="success" dot>Aktif</Badge>
                        ) : (
                          <Badge tone="warning" dot>{member.inviteAccepted ? "Pasif" : "Davet bekliyor"}</Badge>
                        )}
                      </TD>
                      <TD align="right">
                        {canDecideFor(me, member) && (
                        <div className="flex justify-end gap-1">
                          {canSetRate && !member.roles.includes(RoleType.Owner) && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              leftIcon={<ShieldCheck />}
                              disabled={busy}
                              onClick={() => setAccess(member)}
                            >
                              <span className="sr-only whitespace-nowrap! xl:not-sr-only">Rol</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leftIcon={<BriefcaseBusiness />}
                            disabled={busy}
                            onClick={() => setChanging(member)}
                          >
                            <span className="sr-only whitespace-nowrap! xl:not-sr-only">Pozisyon</span>
                          </Button>
                          {member.isActive ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              leftIcon={<UserX />}
                              disabled={busy}
                              onClick={() => onDeactivate(member)}
                            >
                              <span className="sr-only whitespace-nowrap! xl:not-sr-only">Pasifleştir</span>
                            </Button>
                          ) : member.inviteAccepted ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              leftIcon={<UserCheck />}
                              disabled={busy}
                              onClick={() => onReactivate(member)}
                            >
                              <span className="sr-only whitespace-nowrap! xl:not-sr-only">Yeniden aç</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              leftIcon={<MailPlus />}
                              disabled={busy}
                              onClick={() => onResend(member)}
                            >
                              <span className="sr-only whitespace-nowrap! xl:not-sr-only">Yeniden davet et</span>
                            </Button>
                          )}
                        </div>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {visible.length === 0 && (
              <EmptyState compact icon={<Users />} title={needle ? "Aramayla eşleşen kimse yok" : "Bu filtrede kimse yok"} />
            )}
          </Card>
        )}
      </div>

      <div className="mt-8">
        <PositionsPanel positions={positions} staff={staff} canSetRate={canSetRate} />
      </div>

      {changing && (
        <PositionChangeModal
          member={changing}
          positions={positions}
          canSetRate={canSetRate}
          onClose={() => setChanging(null)}
          onSaved={() => {
            setFeedback({ type: "success", text: `${changing.fullName} için pozisyon ve ücret güncellendi.` });
            setChanging(null);
            router.refresh();
          }}
        />
      )}

      {access && (
        <AccessModal
          member={access}
          branches={branches}
          onClose={() => setAccess(null)}
          onSaved={() => {
            setFeedback({ type: "success", text: `${access.fullName} için rol ve şube güncellendi.` });
            setAccess(null);
            router.refresh();
          }}
        />
      )}

      {modalOpen && (
        <TeamModal
          branches={branches}
          positions={positions}
          canInviteManager={canSetRate}
          onClose={() => setModalOpen(false)}
          onInvited={onInvited}
        />
      )}
      {bulkOpen && (
        <BulkInviteModal
          branches={branches}
          positions={positions}
          teamEmails={staff.map((s) => s.email)}
          emailVerified={me.emailVerified}
          onClose={closeBulk}
          onSent={onListSent}
        />
      )}
      {confirmDialog}
    </>
  );
}
