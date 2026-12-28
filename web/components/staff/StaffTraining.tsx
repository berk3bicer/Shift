"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, GraduationCap } from "lucide-react";
import { ApiClientError, approveTraining, markTrainingReady } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatInstantDate } from "@/lib/date";
import { PLAN_DAYS } from "@/lib/training";
import { useReveal } from "@/lib/use-reveal";
import type { MyTrainingDto } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, EmptyState } from "@/components/ui";
import CardBody from "@/components/training/CardBody";

type Item = MyTrainingDto["cards"][number];

// Personelin eğitim kartları: önce sıradaki işler, altta öğrendikleri, varsa bana gösterecek arkadaşlar.
export default function StaffTraining({ training }: { training: MyTrainingDto }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useReveal(error);
  const next = training.cards.filter((c) => !c.approvedAt);
  const done = training.cards.filter((c) => c.approvedAt);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kaydedilemedi. Tekrar dene.");
    } finally {
      setBusy(null);
    }
  }

  const list = (items: Item[]) => (
    <ul className="divide-y divide-line">
      {items.map((i) => {
        const open = openId === i.card.id;
        const status = i.approvedAt
          ? `${i.approvedBy ?? "Yöneticin"} onayladı, ${formatInstantDate(i.approvedAt)}`
          : i.readyAt ? "Göstermeni bekliyorlar"
          : i.card.day && training.dayNo <= PLAN_DAYS ? (i.card.day <= training.dayNo ? "Sırası geldi" : `${i.card.day}. günün işi`) : `${i.card.steps.length} adım`;
        return (
          <li key={i.card.id}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : i.card.id)}
              className="flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-subtle"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[15px] font-medium text-ink">{i.card.title}</span>
                <span className="block text-[13px] text-muted">{status}</span>
              </span>
              {i.approvedAt && <Badge tone="success" icon={<Check />}>Yapabiliyorsun</Badge>}
              <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
            </button>
            {open && (
              <div className="space-y-4 px-5 pb-5 pt-1">
                <CardBody card={i.card} />
                {!i.approvedAt && (
                  i.readyAt ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-4 py-3 text-sm text-ink-soft">
                      <span>İşi bilen birine göster, o onaylasın.</span>
                      <Button type="button" size="sm" variant="ghost" loading={busy === i.card.id} onClick={() => run(i.card.id, () => markTrainingReady(i.card.id, false))}>
                        Vazgeç
                      </Button>
                    </div>
                  ) : (
                    <Button type="button" size="lg" fullWidth loading={busy === i.card.id} onClick={() => run(i.card.id, () => markTrainingReady(i.card.id, true))}>
                      Denedim, gösterebilirim
                    </Button>
                  )
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  if (training.cards.length === 0)
    return <EmptyState bordered icon={<GraduationCap />} title="Henüz kart yok" description="Yöneticin iş kartlarını eklediğinde burada görünür." />;

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-2 panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {error && <Alert className="panel:lg:col-span-full" ref={errorRef} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
      {training.waiting.length > 0 && (
        <Card className="overflow-hidden panel:lg:col-span-full">
          <CardHeader divider title="Sana gösterecekler" description="İşi yaptır, olduysa onayla." />
          <ul className="divide-y divide-line">
            {training.waiting.map((w) => (
              <li key={w.userId + w.cardId} className="flex items-center gap-3 px-5 py-3">
                <p className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-ink">{w.name}</span>
                  <span className="block text-[13px] text-muted">{w.cardTitle}</span>
                </p>
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  loading={busy === w.userId + w.cardId}
                  aria-label={`${w.name}, ${w.cardTitle}: yaptı`}
                  onClick={() => run(w.userId + w.cardId, () => approveTraining(w.cardId, w.userId, true))}
                >
                  Yaptı
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {next.length > 0 && <Card className="overflow-hidden"><CardHeader divider title="Öğreneceklerin" />{list(next)}</Card>}
      {done.length > 0 && <Card className="overflow-hidden"><CardHeader divider title="Bildiklerin" />{list(done)}</Card>}
    </div>
  );
}
