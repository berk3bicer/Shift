"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import type { PositionDto, SetupGuideDto } from "@/lib/types";
import { closeSetupGuide, createChecklist, ApiClientError } from "@/lib/api-client";
import { EVERY_DAY, PRESETS } from "@/lib/checklist";
import { cn } from "@/lib/cn";
import { Alert, Button, ButtonLink, Card, CardHeader, IconButton, useConfirm } from "@/components/ui";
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
  const [planning, setPlanning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addLists() {
    setError(null);
    setAdding(true);
    try {
      for (const p of PRESETS.slice(0, 2)) // kafe açılışı ve kapanışı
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

  const steps: { key: string; done: boolean; title: string; hint: string; action: (next: boolean) => ReactNode }[] = [
    {
      key: "team", done: guide.team, title: "Ekibini ekle", hint: "Listeni Excel'den ya da WhatsApp'tan yapıştır.",
      action: (next) => <ButtonLink href="/ekip?liste=1" size="sm" variant={next ? "primary" : "secondary"}>Listeyi yapıştır</ButtonLink>,
    },
    {
      key: "lists", done: guide.checklists, title: "Günlük listeler", hint: "Açılış ve kapanış listesi hazır gelir, sonra düzeltirsin.",
      action: (next) => <Button type="button" size="sm" variant={next ? "primary" : "secondary"} loading={adding} onClick={addLists}>Listeleri ekle</Button>,
    },
    {
      key: "week", done: guide.week, title: "İlk haftanı kur", hint: "Saatlerini ve kaç kişi gerektiğini yaz.",
      action: (next) => positions.length > 0
        ? <Button type="button" size="sm" variant={next ? "primary" : "secondary"} onClick={() => setPlanning(true)}>Haftayı kur</Button>
        : <ButtonLink href="/ekip" size="sm" variant="secondary">Pozisyon ekle</ButtonLink>,
    },
    {
      key: "publish", done: guide.published, title: "Yayınla", hint: "Kişileri yerleştirip yayınla, ekibe haber gider.",
      action: (next) => guide.week &&
        <ButtonLink href={guide.draftWeek ? `/schedule?week=${guide.draftWeek}` : "/schedule"} size="sm" variant={next ? "primary" : "secondary"}>Çizelgeye git</ButtonLink>,
    },
    {
      key: "clock", done: guide.clockIn, title: "İlk girişi dene", hint: "Şubedeki bir cihazda kodu aç, ekipten biri telefonuyla okutsun.",
      action: (next) => guide.team &&
        <ButtonLink href="/sube-ekrani" size="sm" variant={next ? "primary" : "secondary"}>Şube ekranını kur</ButtonLink>,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const nextKey = steps.find((s) => !s.done)?.key;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Başlangıç"
        description={doneCount === 0 ? "Beş adımda ilk haftan hazır." : `5 adımın ${doneCount} tanesi tamam.`}
        className="sm:min-h-[3.25rem] sm:border-b sm:border-line sm:py-3"
        actions={<IconButton label="Başlangıç kartını kapat" size="sm" type="button" onClick={close}><X /></IconButton>}
      />
      {error && <div className="px-5 pt-4"><Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert></div>}
      {/* Telefonda biten adımlar bir çizgiye iner, yalnız sıradaki iş açık durur. */}
      <div aria-hidden="true" className="flex gap-1.5 px-5 pt-4 sm:hidden">
        {steps.map((s) => (
          <span key={s.key} className={cn("h-1.5 flex-1 rounded-full", s.done ? "bg-success" : s.key === nextKey ? "bg-ink/25" : "bg-ink/10")} />
        ))}
      </div>
      <ol className="divide-line sm:divide-y lg:grid lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        {steps.map((s, i) => (
          <li key={s.key} aria-current={s.key === nextKey ? "step" : undefined} className={cn("flex gap-3 px-5 py-4 lg:flex-col lg:px-4", s.key !== nextKey && "max-sm:sr-only")}>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums [&_svg]:size-4",
                s.done ? "bg-success-soft text-success-ink" : s.key === nextKey ? "bg-primary text-on-primary" : "bg-subtle text-muted",
              )}
            >
              {s.done ? <Check /> : i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h3 className={cn("text-sm font-medium leading-7 lg:leading-5", s.done ? "text-muted" : "text-ink")}>
                {s.title}
                {s.done && <span className="sr-only">, tamamlandı</span>}
              </h3>
              {!s.done && (
                <>
                  <p className="text-xs leading-5 text-muted lg:mt-1">{s.hint}</p>
                  <div className="mt-3 empty:hidden lg:mt-auto lg:pt-3">{s.action(s.key === nextKey)}</div>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      {planning && <FirstWeekModal branchId={branchId} monday={monday} positions={positions} onClose={() => setPlanning(false)} />}
      {confirmDialog}
    </Card>
  );
}
