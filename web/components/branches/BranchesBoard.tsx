"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Store } from "lucide-react";
import type { BranchDto, StaffDto } from "@/lib/types";
import { branchViewers, type BranchViewer } from "@/lib/branch-access";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import BranchModal from "./BranchModal";

const names = (viewers: BranchViewer[]) => viewers.map((v) => `${v.name} (${v.role})`).join(", ");

// İşletmenin şubeleri ve her birini panelden kimin gördüğü. Yalnız sahip açar.
export default function BranchesBoard({ branches, staff }: { branches: BranchDto[]; staff: StaffDto[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<BranchDto | "new" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const { everywhere, of } = branchViewers(staff);
  const addButton = <Button type="button" leftIcon={<Plus />} onClick={() => setOpen("new")}>Şube ekle</Button>;

  return (
    <>
      <PageHeader
        keepDescription
        title="Şubeler"
        description={branches.length > 1 ? "Kimin hangi şubeyi göreceğini Ekip sayfasında, kişiye tıklayıp seçersin." : "Tek şuben varken herkes bu şubededir. İkinci şubeyi ekleyince kişinin şubelerini Ekip sayfasında, kişiye tıklayıp seçersin."}
        actions={branches.length > 0 ? addButton : undefined}
      />
      {saved && <Alert tone="success" className="mb-4" onDismiss={() => setSaved(null)}>{saved}</Alert>}

      {branches.length === 0 ? (
        <EmptyState bordered icon={<Store />} title="Henüz şube yok" description="İlk şubeni ekleyerek başla." action={addButton} />
      ) : (
        <Card className="overflow-hidden">
          {everywhere.length > 0 && (
            <p className="border-b border-line bg-subtle px-5 py-3 text-[13px] text-ink-soft">
              <span className="font-medium text-ink">Bütün şubeleri görenler:</span> {names(everywhere)}
            </p>
          )}
          <ul className="divide-y divide-line">
            {branches.map((b) => {
              const viewers = of(b.id);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpen(b)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-subtle">
                    <span className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-6">
                      <span className="block min-w-0">
                        <span className="block text-sm font-medium text-ink">{b.name}</span>
                        {b.address && <span className="block text-[13px] text-muted">{b.address}</span>}
                      </span>
                      <span className="block text-[13px] text-ink-soft max-md:mt-1">
                        {viewers.length > 0 ? names(viewers) : <span className="text-muted">Kendi yöneticisi yok</span>}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {open && (
        <BranchModal
          branch={open === "new" ? null : open}
          canDelete={branches.length > 1}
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
