"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import type { PositionDto, SetupGuideDto } from "@/lib/types";
import { closeSetupGuide, createChecklist, ApiClientError } from "@/lib/api-client";
import { EVERY_DAY, PRESETS } from "@/lib/checklist";
import { cn } from "@/lib/cn";
import { Alert, Button, ButtonLink, Card, IconButton, useConfirm } from "@/components/ui";
import FirstWeekModal from "./FirstWeekModal";

// Yeni işletmenin ilk adımları. Adım, işi yapınca kendiliğinden tamamlanır; hepsi bitince kart kaybolur.
export default function SetupGuide({
  guide,
  branchId,
  monday,
  positions,
}: {
  guide: SetupGuideDto;
  branchId: string;
  monday: string;
  positions: PositionDto[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [picked, setPicked] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addLists() {
    setError(null);
    setAdding(true);
    try {
      for (const p of PRESETS.slice(0, 2)) // açılış ve kapanış
        await createChecklist({
          name: p.name, type: p.type, items: p.items, days: EVERY_DAY,
          branchId: null, positionId: null, dueTime: null, notifyMissed: false, inLogbook: false,
        });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Listeler eklenemedi. Kontrol Listeleri sayfasına bakıp eksik olanı ekle.");
    } finally {
      setAdding(false);
      router.refresh();
    }
  }

  async function close() {
    const ok = await confirm({
      title: "Başlangıç kartı kapatılsın mı?",
      description: "Kart bir daha görünmez. Adımların hepsine menüden ulaşabilirsin.",
      confirmLabel: "Kartı kapat",
    });
    if (!ok) return;
    try {
      await closeSetupGuide();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kart kapatılamadı.");
    }
  }

  const steps: { key: string; done: boolean; title: string; hint: string; action: ReactNode }[] = [
    {
      key: "team", done: guide.team, title: "Ekibini ekle", hint: "Listeni Excel'den ya da WhatsApp'tan yapıştır.",
      action: <ButtonLink href="/ekip?liste=1" size="sm" variant="primary">Listeyi yapıştır</ButtonLink>,
    },
    {
      key: "lists", done: guide.checklists, title: "Günlük listeler", hint: "Açılış ve kapanış listesi hazır gelir, sonra düzeltirsin.",
      action: <Button type="button" size="sm" variant="primary" loading={adding} onClick={addLists}>Listeleri ekle</Button>,
    },
    {
      key: "week", done: guide.week, title: "İlk haftanı kur", hint: "Saatlerini ve kaç kişi gerektiğini yaz.",
      action: positions.length > 0
        ? <Button type="button" size="sm" variant="primary" onClick={() => setPlanning(true)}>Haftayı kur</Button>
        : <ButtonLink href="/ekip" size="sm" variant="primary">Pozisyon ekle</ButtonLink>,
    },
    {
      key: "publish", done: guide.published, title: "Yayınla", hint: "Kişileri yerleştirip yayınla, ekibe haber gider.",
      action: guide.week &&
        <ButtonLink href={guide.draftWeek ? `/schedule?week=${guide.draftWeek}` : "/schedule"} size="sm" variant="primary">Çizelgeye git</ButtonLink>,
    },
    {
      key: "clock", done: guide.clockIn, title: "İlk girişi dene", hint: "Şubedeki bir cihazda kodu aç, ekipten biri telefonuyla okutsun.",
      action: guide.team &&
        <ButtonLink href="/sube-ekrani" size="sm" variant="primary">Şube ekranını kur</ButtonLink>,
    },
  ];
  const current = steps.find((s) => s.key === picked && !s.done) ?? steps.find((s) => !s.done);

  return (
    <Card className="px-5 py-3 max-sm:px-4">
      {error && <Alert tone="danger" className="mb-3" onDismiss={() => setError(null)}>{error}</Alert>}
      {/* Tek şerit: adımlar numarayla, yalnız sıradaki (ya da dokunulan) iş açık yazılır. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-center gap-3">
          <h2 className="text-heading text-ink">Başlangıç</h2>
          <ol className="flex items-center gap-1 touch:gap-0">
            {steps.map((s, i) => {
              const active = s.key === current?.key;
              const dot = (
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums [&_svg]:size-3.5",
                    s.done ? "bg-success-soft text-success-ink" : active ? "bg-primary text-on-primary" : "bg-subtle text-muted",
                  )}
                >
                  {s.done ? <Check aria-hidden="true" /> : <span aria-hidden="true">{i + 1}</span>}
                  <span className="sr-only">{s.title}{s.done && ", tamamlandı"}</span>
                </span>
              );
              return (
                <li key={s.key} title={s.title} aria-current={active ? "step" : undefined}>
                  {s.done ? dot : (
                    <button type="button" onClick={() => setPicked(s.key)} className="flex items-center justify-center rounded-full transition-[scale] active:scale-[0.97] motion-reduce:active:scale-100 touch:size-9">{dot}</button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <IconButton label="Başlangıç kartını kapat" size="sm" type="button" className="-mr-2 ml-auto sm:order-last sm:ml-0" onClick={close}><X /></IconButton>
        {current && (
          <div className="flex min-w-0 flex-1 basis-80 items-center justify-between gap-4 max-sm:basis-full">
            <p className="min-w-0 text-[13px] leading-5 text-muted"><span className="font-semibold text-ink">{current.title}.</span> {current.hint}</p>
            <div className="shrink-0 empty:hidden">{current.action}</div>
          </div>
        )}
      </div>
      {planning && <FirstWeekModal branchId={branchId} monday={monday} positions={positions} onClose={() => setPlanning(false)} />}
      {confirmDialog}
    </Card>
  );
}
