"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BranchDto, PositionDto, StaffDto } from "@/lib/types";
import { ROLE_LABELS } from "@/lib/types";
import { resendInvite, deactivateStaff, ApiClientError } from "@/lib/api-client";
import { Users, UserPlus, MailPlus, UserX } from "lucide-react";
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
}: {
  staff: StaffDto[];
  branches: BranchDto[];
  positions: PositionDto[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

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

  const inviteButton = (
    <Button type="button" leftIcon={<UserPlus />} onClick={() => setModalOpen(true)}>
      Personel davet et
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Ekip"
        description="Personeli davet et, rollerini ve durumlarını yönet."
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
                        <p className="text-xs text-muted">{member.positionName ?? "Pozisyon yok"}</p>
                      </TD>
                      <TD className="hidden sm:table-cell">
                        {member.isActive ? (
                          <Badge tone="success" dot>Aktif</Badge>
                        ) : (
                          <Badge tone="warning" dot>Beklemede / Pasif</Badge>
                        )}
                      </TD>
                      <TD align="right">
                        {member.isActive ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leftIcon={<UserX />}
                            disabled={busy}
                            onClick={() => onDeactivate(member)}
                          >
                            <span className="sr-only sm:not-sr-only">Pasifleştir</span>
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
                            <span className="sr-only sm:not-sr-only">Yeniden davet et</span>
                          </Button>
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

      {modalOpen && (
        <TeamModal
          branches={branches}
          positions={positions}
          onClose={() => setModalOpen(false)}
          onInvited={onInvited}
        />
      )}
      {confirmDialog}
    </>
  );
}
