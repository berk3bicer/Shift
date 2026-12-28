"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardPaste, ListChecks, Pencil, Plus, UserPlus, Users } from "lucide-react";
import { roleNameOf, RoleType, type BranchDto, type MeResponse, type PositionDto, type RoleDto, type StaffDto } from "@/lib/types";
import { formatMoney } from "@/lib/format";
import { positionTone } from "@/lib/position-color";
import { Permission } from "@/lib/permissions";
import { can, isOwner } from "@/lib/roles";
import { teamGroups } from "@/lib/team-groups";
import { StaffListKind } from "@/lib/types";
import { ActionMenu, Alert, Avatar, Button, Card, EmptyState, Input, PageHeader } from "@/components/ui";
import BulkInviteModal from "./BulkInviteModal";
import ListTemplateModal from "./ListTemplateModal";
import PositionModal from "./PositionModal";
import TeamModal from "./TeamModal";

type Feedback = { type: "success" | "error"; text: string } | null;

// Ekip, çizelgedeki düzenle: pozisyon bandı ve altında kişileri. Satırda yalnız sıra dışı olan
// yazar (rol, bekleyen davet, süren liste); e-posta, ücret ve bütün işlemler kişinin sayfasındadır.
export default function TeamBoard({
  staff,
  branches,
  positions,
  roles,
  me,
  branchId,
  openList,
}: {
  branchId: string | null; // menüde seçili şube
  openList: boolean; // Başlangıç kartından gelince toplu davet açık başlar
  me: MeResponse;
  staff: StaffDto[];
  branches: BranchDto[];
  positions: PositionDto[];
  roles: RoleDto[]; // işletmenin kendi rolleri; yalnız sahibe dolu gelir
}) {
  const router = useRouter();
  const seesPay = can(me, Permission.Pay);
  const canSetRate = isOwner(me.roles); // saat ücreti, rol ve şube yalnız işletme sahibinde
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(openList);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [query, setQuery] = useState(useSearchParams().get("ara") ?? "");
  const [template, setTemplate] = useState(false);
  const [position, setPosition] = useState<PositionDto | "new" | null>(null);

  const { groups, passive, removed } = teamGroups(staff, positions, query);

  // Arama adreste durur: kişi sayfasından geri dönünce yerinde kalır.
  function search(value: string) {
    setQuery(value);
    window.history.replaceState(null, "", value ? `?ara=${encodeURIComponent(value)}` : "/ekip");
  }

  // Kişi sayfasında silinen kişinin haberi burada söylenir.
  useEffect(() => {
    const text = sessionStorage.getItem("ekip-haber");
    if (!text) return;
    sessionStorage.removeItem("ekip-haber");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcı deposu yalnız bağlandıktan sonra okunur
    setFeedback({ type: "success", text });
  }, []);

  // Herkeste aynı olan (Personel, Aktif, menüde seçili şube) yazılmaz.
  function noteOf(m: StaffDto): string {
    const role = m.roles.every((r) => r === RoleType.Staff) ? [] : [roleNameOf(m)];
    if (m.allBranches) return [...role, "Bütün şubeler"].join(", ");
    const known = branches.filter((b) => m.branchIds.includes(b.id)); // yönetici, kendi bakmadığı şubenin adını görmez
    const at = known.length === 1 && known[0].id === branchId ? [] : known.map((b) => b.name);
    return [...role, ...at].join(", ");
  }

  function onInvited(email: string) {
    setModalOpen(false);
    setFeedback({ type: "success", text: `Davet gönderildi, ${email} adresine e-posta yollandı. Gelmediyse spam klasörüne de baksın.` });
    router.refresh();
  }

  function closeBulk() {
    setBulkOpen(false);
    if (openList) router.replace("/ekip"); // yenileyince pencere tekrar açılmasın
  }

  function onListSent(invited: number, mailFailed: string[], allDone: boolean) {
    setFeedback(
      mailFailed.length > 0
        ? { type: "error", text: `${mailFailed.join(", ")} eklendi ama davet e-postası gitmedi. Kişiye tıklayıp yeniden gönder.` }
        : { type: "success", text: `${invited} kişiye davet e-postası gönderildi. Göremeyen spam klasörüne de baksın.` },
    );
    if (allDone) closeBulk();
    router.refresh();
  }

  const templateItem = { label: "Giriş ve çıkış listesi", icon: <ListChecks />, onSelect: () => setTemplate(true) };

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

  const memberButton = (m: StaffDto) => {
    const note = noteOf(m);
    return (
      <li key={m.id} className="min-w-0">
        <Link
          href={`/ekip/${m.id}`}
          onClick={() => sessionStorage.setItem("ekip-den", m.id)}
          className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-subtle"
        >
          <Avatar name={m.fullName} toned />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">{m.fullName}</span>
            {note && <span className="block text-xs text-muted">{note}</span>}
            {!m.isActive && !m.inviteAccepted && <span className="block text-xs font-medium text-warning-ink">Davet bekliyor</span>}
            {m.openList && (
              <span className="block text-xs tabular-nums text-ink-soft">
                {m.openList.kind === StaffListKind.Exit ? "Çıkış" : "Giriş"} listesi {m.openList.done}/{m.openList.total}
              </span>
            )}
          </span>
        </Link>
      </li>
    );
  };
  const people = (members: StaffDto[]) => (
    <ul className="grid gap-1 p-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{members.map(memberButton)}</ul>
  );
  const neutral = { "--tone": "var(--color-muted)" } as CSSProperties;

  return (
    <>
      <PageHeader
        title="Ekip"
        description={me.coversAll ? "Düzenlemek için kişiye ya da pozisyona tıkla." : "Düzenlemek için kişiye tıkla."}
        actions={
          staff.length > 0 && (
            <>
              <div className="flex gap-2 max-sm:hidden">
                {inviteButton}
                {canSetRate && <ActionMenu label="Ekip işlemleri" items={[templateItem]} />}
              </div>
              {/* Telefonda davet öne çıkar, seyrek işler üç noktada. */}
              <div className="flex gap-2 sm:hidden">
                <Button type="button" leftIcon={<UserPlus />} onClick={() => setModalOpen(true)}>Davet et</Button>
                <ActionMenu
                  label="Ekip işlemleri"
                  items={[
                    { label: "Listeden davet et", icon: <ClipboardPaste />, onSelect: () => setBulkOpen(true) },
                    { label: "Yeni pozisyon", icon: <Plus />, onSelect: () => setPosition("new") },
                    ...(canSetRate ? [templateItem] : []),
                  ]}
                />
              </div>
            </>
          )
        }
      >
        {staff.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <Input
              type="search"
              aria-label="Personel ara"
              placeholder="Personel ara"
              value={query}
              onChange={(e) => search(e.target.value)}
              className="sm:w-72!"
            />
            <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<Plus />} onClick={() => setPosition("new")}>
              Yeni pozisyon
            </Button>
          </div>
        )}
      </PageHeader>

      {staff.length === 0 ? (
        <EmptyState
          bordered
          icon={<Users />}
          title="Henüz personel yok"
          description="İlk personeli davet ederek başla."
          action={inviteButton}
        />
      ) : (
        <div className="space-y-6">
          {groups.length > 0 && (
            <Card className="overflow-hidden">
              {groups.map(({ position: p, members }) => (
                <section
                  key={p?.id ?? "yok"}
                  aria-label={p?.name ?? "Pozisyonu yok"}
                  style={p ? ({ "--tone": positionTone(p.colorCode) } as CSSProperties) : neutral}
                >
                  {p && !me.coversAll ? (
                    // Pozisyon bütün şubelerde ortak: tek şubenin yöneticisi görür, değiştiremez.
                    <h2 className="flex min-h-10 items-center gap-3 bg-tone-soft px-4 py-2 text-sm font-semibold text-tone-ink">
                      <span className="min-w-0 flex-1">{p.name}{!p.isActive && " (kaldırıldı)"}</span>
                      {seesPay && <span className="font-normal tabular-nums text-ink-soft">{p.hourlyRate == null ? "Ücret girilmedi" : `${formatMoney(p.hourlyRate)} / saat`}</span>}
                    </h2>
                  ) : p ? (
                    <button
                      type="button"
                      onClick={() => setPosition(p)}
                      className="group/band flex min-h-10 w-full items-center gap-3 bg-tone-soft px-4 py-2 text-left text-sm"
                    >
                      <span className="min-w-0 flex-1 font-semibold text-tone-ink">{p.name}{!p.isActive && " (kaldırıldı)"}</span>
                      {seesPay && <span className="tabular-nums text-ink-soft">{p.hourlyRate == null ? "Ücret girilmedi" : `${formatMoney(p.hourlyRate)} / saat`}</span>}
                      <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-muted transition-colors group-hover/band:text-ink" />
                      <span className="sr-only">Pozisyonu düzenle</span>
                    </button>
                  ) : (
                    <h2 className="flex min-h-10 items-center bg-tone-soft px-4 py-2 text-sm font-semibold text-tone-ink">Pozisyonu yok</h2>
                  )}
                  {members.length > 0 ? people(members) : <p className="px-4 py-3 text-[13px] text-muted">Bu pozisyonda kimse yok.</p>}
                </section>
              ))}
            </Card>
          )}

          {passive.length > 0 && (
            <Card className="overflow-hidden" style={neutral}>
              <h2 className="px-4 pt-3 text-sm font-medium text-muted">Pasif personel</h2>
              {people(passive)}
            </Card>
          )}

          {groups.length === 0 && passive.length === 0 && (
            <EmptyState bordered compact icon={<Users />} title="Aramayla eşleşen kimse yok" />
          )}

          {removed.length > 0 && me.coversAll && (
            <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-muted">
              Kaldırılan pozisyonlar:
              {removed.map((p) => (
                <Button key={p.id} type="button" variant="ghost" size="sm" onClick={() => setPosition(p)}>{p.name}</Button>
              ))}
            </p>
          )}
        </div>
      )}

      {feedback && (
        // Yüzer: sayfanın neresinde işlem yapılırsa yapılsın sonuç görünür (çizelgeyle aynı).
        <div className="fixed bottom-[calc(var(--bar)+0.75rem)] left-[calc(var(--side)+1rem)] right-4 z-40 mx-auto max-w-lg rounded-lg shadow-float">
          <Alert tone={feedback.type === "error" ? "danger" : "success"} onDismiss={() => setFeedback(null)}>
            {feedback.text}
          </Alert>
        </div>
      )}

      {template && (
        <ListTemplateModal
          onClose={() => setTemplate(false)}
          onSaved={() => { setTemplate(false); setFeedback({ type: "success", text: "Liste kaydedildi." }); }}
        />
      )}

      {position && (
        <PositionModal
          position={position === "new" ? null : position}
          others={positions.filter((p) => p.isActive && (position === "new" || p.id !== position.id))}
          canSetRate={canSetRate}
          seesPay={seesPay}
          onClose={() => setPosition(null)}
          onSaved={(text) => {
            setFeedback({ type: "success", text });
            setPosition(null);
            router.refresh();
          }}
        />
      )}

      {modalOpen && (
        <TeamModal
          branches={branches}
          positions={positions}
          me={me}
          roles={roles}
          branchId={branchId}
          onClose={() => setModalOpen(false)}
          onInvited={onInvited}
        />
      )}
      {bulkOpen && (
        <BulkInviteModal
          branchId={branchId}
          branches={branches}
          positions={positions}
          teamEmails={staff.map((s) => s.email)}
          emailVerified={me.emailVerified}
          onClose={closeBulk}
          onSent={onListSent}
        />
      )}
    </>
  );
}
