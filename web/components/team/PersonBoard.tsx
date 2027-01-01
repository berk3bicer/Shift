"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import {
  ApiClientError, deactivateStaff, eraseStaff, fetchStaffMember, reactivateStaff, resendInvite, savePayrollPeople, startStaffList,
} from "@/lib/api-client";
import { formatDate, todayIso } from "@/lib/date";
import { isLacking } from "@/lib/documents";
import { Permission } from "@/lib/permissions";
import { listName, pickSection, type Section } from "@/lib/person-page";
import { can, hasLeft, isOwner, isPending } from "@/lib/roles";
import {
  roleNameOf, RoleType, StaffListKind,
  type BranchDto, type LeaveBalanceDto, type MeResponse, type PersonDocumentsDto, type PositionDto, type RoleDto, type StaffDetailDto, type StaffDto,
  type StaffListsDto,
} from "@/lib/types";
import LeaveSetupModal from "@/components/timeoff/LeaveSetupModal";
import PersonDocuments from "@/components/documents/PersonDocuments";
import { Alert, Button, Card, CardBody, Field, Input, Modal, ModalBody, ModalFooter, PageHeader, SegmentedControl, useConfirm } from "@/components/ui";
import InviteCodeModal from "./InviteCodeModal";
import MemberForm, { Info } from "./MemberForm";
import StaffEmailModal from "./StaffEmailModal";
import StaffListTab from "./StaffListTab";

type Action = "resend" | "deactivate" | "reactivate" | "erase";

// Bir kişinin her şeyi: bilgiler ve hesabı, belgeleri, işe giriş ya da ayrılış listesi.
export default function PersonBoard({ member, detail, me, branches, positions, roles, documents, lists, leave }: {
  member: StaffDto;
  detail: StaffDetailDto | null;
  me: MeResponse;
  branches: BranchDto[];
  positions: PositionDto[];
  roles: RoleDto[];
  documents: PersonDocumentsDto | null; // görme izni yoksa null
  lists: StaffListsDto | null;
  leave: LeaveBalanceDto | null; // işe giriş tarihini değiştirebiliyorsa
}) {
  const router = useRouter();
  const params = useSearchParams();
  const team = can(me, Permission.Team);
  const listTab = lists?.open ? listName(lists.open.kind) : hasLeft(member) ? "Ayrılış" : "İşe alıştırma";
  const tabs: { value: Section; label: string; count?: number }[] = [
    ...(team ? [{ value: "bilgiler" as const, label: "Bilgiler" }] : []),
    ...(documents ? [{ value: "belgeler" as const, label: "Belgeler", count: documents.documents.filter(isLacking).length }] : []),
    ...(lists ? [{ value: "liste" as const, label: listTab }] : []),
  ];
  const section = pickSection(params.get("bolum"), tabs.map((t) => t.value));
  // Sekme geçmişe yazılmaz: geri tuşu sayfadan çıkarır.
  const go = (next: Section) => window.history.replaceState(null, "", `?bolum=${next}`);

  // Ekip'ten gelindiyse geri dönünce arama ve kaydırma yeri durur.
  const fromTeam = useRef(false);
  useEffect(() => {
    if (sessionStorage.getItem("ekip-den") === member.id) {
      fromTeam.current = true;
      sessionStorage.removeItem("ekip-den");
    }
  }, [member.id]);
  function back(e: MouseEvent) {
    if (!fromTeam.current || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    router.back();
  }

  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState<Action | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveSetup, setLeaveSetup] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);

  const owner = isOwner(me.roles);
  const canEdit = member.canDecide;
  // Başka şubede de çalışan kişinin hesabını sahip kapatıp açar (yönetici yalnız kendi şubelerini görür).
  const canClose = owner || (!member.allBranches && member.branchIds.every((id) => branches.some((b) => b.id === id)));
  const canLeave = !!lists && canEdit && !hasLeft(member) && member.id !== me.userId
    && !member.roles.includes(RoleType.Owner) && lists.open?.kind !== StaffListKind.Exit;
  const pending = isPending(member);
  const left = hasLeft(member);

  async function onAction(action: Action) {
    if (action === "deactivate") {
      const ok = await confirm({
        title: `${member.fullName} pasifleştirilsin mi?`,
        description: !pending
          ? "Kişinin panele erişimi kapanır, başlamamış vardiyaları açık vardiyaya, bitmemiş görevleri atanmamışa döner. Bekleyen talepleri kapanır. Geçmiş kayıtları silinmez."
          : `${member.email ? "Davet bağlantısı çalışmaz olur. " : ""}Kişi ekipten ayrılmış sayılır, başlamamış vardiyaları açık vardiyaya, bitmemiş görevleri atanmamışa döner. Geçmiş kayıtları silinmez.`,
        confirmLabel: "Pasifleştir",
        tone: "danger",
      });
      if (!ok) return;
    }
    if (action === "erase") {
      const ok = await confirm({
        title: !pending ? `${member.fullName} için bilgiler silinsin mi?` : member.email ? `${member.fullName} için davet silinsin mi?` : `${member.fullName} silinsin mi?`,
        description: pending
          ? `${member.email ? "Davet bağlantısı çalışmaz olur, adı ve e-postası silinir." : "Adı silinir, geri alınamaz."} Yazıldığı vardiyalar açık vardiyaya döner. Saat kaydı varsa satırları “Silinen kişi” adıyla kalır.`
          : "Adı, iletişim bilgisi, izinleri, müsaitliği, belgeleri, yüklenen dosyaları ve listeleri kalıcı silinir, geri alınamaz. Saat ve bordro satırları “Silinen kişi” adıyla kalır. Adıyla saklaman gereken bordroyu önce indir. Başkalarının yazdığı notlarda adı geçiyorsa orada durur.",
        confirmLabel: !pending ? "Kalıcı sil" : member.email ? "Daveti sil" : "Kişiyi sil",
        tone: "danger",
      });
      if (!ok) return;
    }
    setFeedback(null);
    setBusy(action);
    let freed = "";
    let back = false; // şifresiz kişi yeniden açılınca aktif olmaz, ekibe döner
    try {
      if (action === "resend") await resendInvite(member.id);
      else if (action === "deactivate") {
        const { openedShifts, releasedTasks } = await deactivateStaff(member.id);
        if (openedShifts > 0) freed += ` ${openedShifts} vardiyası açığa çıktı, çizelgeden yerine birini yazabilirsin.`;
        if (releasedTasks > 0) freed += ` ${releasedTasks} görevi atanmamışa döndü.`;
      }
      else if (action === "erase") {
        await eraseStaff(member.id);
        sessionStorage.setItem("ekip-haber", !pending ? `${member.fullName} için bilgiler silindi.` : member.email ? "Davet silindi." : `${member.fullName} silindi.`);
        router.push("/ekip");
        return;
      }
      else {
        await reactivateStaff(member.id);
        back = await fetchStaffMember(member.id).then((m) => !m.isActive, () => !member.email);
      }
      setFeedback({
        type: "success",
        text:
          action === "resend" ? `Davet ${member.email} adresine yeniden gönderildi. Gelmediyse spam klasörüne de baksın.`
          : action === "deactivate" ? `${member.fullName} pasifleştirildi.${freed}`
          : back ? `${member.fullName} ekibe geri alındı.`
          : `${member.fullName} yeniden aktifleştirildi.`,
      });
      if (action !== "resend") router.refresh();
    } catch (err) {
      setFeedback({ type: "danger", text: err instanceof ApiClientError ? err.message : "İşlem başarısız." });
    }
    setBusy(null);
  }

  const role = roleNameOf(member);
  const erasable = canEdit && !member.isActive && owner;
  const closable = canEdit && (member.isActive || pending) && canClose && member.id !== me.userId;

  return (
    <div className="max-w-3xl">
      {confirmDialog}
      <Link href={team ? "/ekip" : "/documents"} onClick={team ? back : undefined} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ChevronLeft aria-hidden="true" className="size-4" />
        {team ? "Ekip" : "Belgeler"}
      </Link>
      <PageHeader keepDescription title={member.fullName} description={[role, member.positionName].filter(Boolean).join(", ")}>
        {tabs.length > 1 && <SegmentedControl<Section> label="Bölüm" options={tabs} value={section} onChange={go} />}
      </PageHeader>

      {section === "bilgiler" && (
        <div className="space-y-6">
          {(left || pending) && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-warning-soft py-2 pl-3.5 pr-2 text-sm text-warning-ink">
              {left ? "Pasif, panele giremez." : member.email ? "Hesabını henüz açmadı." : "Hesabı yok; panele giremez, bildirim almaz. Saatini sen girersin."}
              {left && canEdit && canClose && (
                <Button type="button" variant="secondary" className="h-11!" loading={busy === "reactivate"} disabled={busy !== null} onClick={() => void onAction("reactivate")}>
                  Yeniden aç
                </Button>
              )}
              {pending && canEdit && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" className="h-11!" disabled={busy !== null} onClick={() => setCodeOpen(true)}>
                    Kod göster
                  </Button>
                  {member.email ? (
                    <Button type="button" variant="secondary" className="h-11!" loading={busy === "resend"} disabled={busy !== null} onClick={() => void onAction("resend")}>
                      Daveti yeniden gönder
                    </Button>
                  ) : (
                    <Button type="button" variant="secondary" className="h-11!" disabled={busy !== null} onClick={() => setEmailOpen(true)}>
                      E-posta ekle
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <MemberForm
            member={member}
            me={me}
            branches={branches}
            positions={positions}
            roles={roles}
            onSaved={() => { setFeedback({ type: "success", text: `${member.fullName} güncellendi.` }); router.refresh(); }}
          />

          <Card>
            <CardBody className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <Info label="E-posta" value={member.email ?? "Girilmedi"} />
                {pending && canEdit && member.email && (
                  <Button type="button" variant="secondary" className="h-11!" onClick={() => setEmailOpen(true)}>
                    Değiştir<span className="sr-only">: e-posta</span>
                  </Button>
                )}
              </div>
              {detail?.phoneNumber && <Info label="Telefon" value={detail.phoneNumber} />}
              {detail && (
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <Info label="İşe giriş" value={detail.employmentStartDate ? formatDate(detail.employmentStartDate) : "Girilmedi"} />
                  {leave && (
                    <Button type="button" variant="secondary" className="h-11!" onClick={() => setLeaveSetup(true)}>
                      {detail.employmentStartDate ? "Değiştir" : "Tarihi gir"}<span className="sr-only">: işe giriş</span>
                    </Button>
                  )}
                </div>
              )}
              {detail && hasLeft(member) && (
                can(me, Permission.Pay) && canEdit ? (
                  <EndDate
                    key={detail.employmentEndDate ?? ""}
                    userId={member.id}
                    value={detail.employmentEndDate}
                    onSaved={() => { setFeedback({ type: "success", text: "Ayrıldığı gün kaydedildi." }); router.refresh(); }}
                  />
                ) : (
                  <Info label="Ayrıldığı gün" value={detail.employmentEndDate ? formatDate(detail.employmentEndDate) : "Girilmedi"} />
                )
              )}
            </CardBody>
          </Card>

          {canEdit && !canClose && <p className="text-[13px] text-muted">Başka bir şubede de çalışıyor. Hesabını yalnız işletme sahibi kapatıp açabilir.</p>}

          {(canLeave || closable || erasable) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              {canLeave && (
                <Button type="button" variant="secondary" className="h-11!" disabled={busy !== null} onClick={() => setLeaving(true)}>İşten ayrılıyor</Button>
              )}
              {closable && (
                <Button type="button" variant="danger-soft" className="h-11!" loading={busy === "deactivate"} disabled={busy !== null} onClick={() => void onAction("deactivate")}>
                  Pasifleştir
                </Button>
              )}
              {erasable && (
                <Button type="button" variant="danger-soft" className="h-11!" loading={busy === "erase"} disabled={busy !== null} onClick={() => void onAction("erase")}>
                  {!pending ? "Bilgilerini sil" : member.email ? "Daveti sil" : "Kişiyi sil"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {section === "belgeler" && documents && <PersonDocuments data={documents} personName={member.fullName} />}
      {section === "liste" && lists && <StaffListTab member={member} lists={lists} canDocuments={!!documents} onGo={go} />}

      {codeOpen && <InviteCodeModal userId={member.id} fullName={member.fullName} onClose={() => setCodeOpen(false)} />}
      {emailOpen && (
        <StaffEmailModal
          member={member}
          onClose={() => setEmailOpen(false)}
          onSaved={(email) => {
            setEmailOpen(false);
            setFeedback({ type: "success", text: `Davet ${email} adresine gönderildi. Gelmediyse spam klasörüne de baksın.` });
            router.refresh();
          }}
        />
      )}
      {leaveSetup && leave && <LeaveSetupModal person={leave} onClose={() => setLeaveSetup(false)} onSaved={() => { setLeaveSetup(false); router.refresh(); }} />}
      {leaving && (
        <LeavingModal
          member={member}
          onClose={() => setLeaving(false)}
          onStarted={() => { setLeaving(false); go("liste"); router.refresh(); }}
        />
      )}

      {feedback && (
        // Yüzer: sayfanın neresinde işlem yapılırsa yapılsın sonuç görünür (çizelgeyle aynı).
        <div className="fixed bottom-[calc(var(--bar)+0.75rem)] left-[calc(var(--side)+1rem)] right-4 z-40 mx-auto max-w-lg rounded-lg shadow-float">
          <Alert tone={feedback.type} onDismiss={() => setFeedback(null)}>{feedback.text}</Alert>
        </div>
      )}
    </div>
  );
}

// Bordro dosyasındaki kuralın aynısı: ileri tarih ve son çalışma gününden öncesi sunucuda reddedilir.
function EndDate({ userId, value, onSaved }: { userId: string; value: string | null; onSaved: () => void }) {
  const [day, setDay] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await savePayrollPeople([{ userId, endDate: day }]);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Tarih kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <Field label="Ayrıldığı gün" htmlFor="end-date" error={error}>
        <div className="flex flex-wrap items-center gap-2">
          <Input id="end-date" type="date" required max={todayIso()} value={day} onChange={(e) => setDay(e.target.value)} className="w-44!" />
          {day !== (value ?? "") && <Button type="submit" variant="secondary" loading={saving}>Kaydet</Button>}
        </div>
      </Field>
    </form>
  );
}

function LeavingModal({ member, onClose, onStarted }: { member: StaffDto; onClose: () => void; onStarted: () => void }) {
  const [day, setDay] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await startStaffList(member.id, StaffListKind.Exit, day || null);
      onStarted();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Liste başlatılamadı.");
      setSaving(false);
    }
  }

  return (
    <Modal title="İşten ayrılıyor" description={member.fullName} onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Son günü" htmlFor="last-day" optional hint="Belli değilse boş bırak. Hesabı açık kalır, ona bildirim gitmez.">
            <Input id="last-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Ayrılış listesini aç</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
