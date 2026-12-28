"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, Users } from "lucide-react";
import { ApiClientError, updateDailyWork } from "@/lib/api-client";
import type { DailyWorkDto } from "@/lib/types";
import { Alert, Card, CardBody, CardFooter, FormSection } from "@/components/ui";
import SaveButton from "./SaveButton";

const CHOICES = [
  { runs: false, icon: UserCheck, title: "Yöneticilerim yürütüyor", text: "Bildirimler yetki verdiğin yöneticilere gider, sana gelmez. Yetkili yöneticisi olmayan şubenin bildirimi sana gelir." },
  { runs: true, icon: Users, title: "Ben de yürütüyorum", text: "Yöneticilerle birlikte sana da gelir." },
];

// Yalnız sahip: onay bekleyen günlük işlerin bildirimi kime gitsin.
export default function DailyWorkForm({ initial }: { initial: DailyWorkDto }) {
  const router = useRouter();
  const [runs, setRuns] = useState(initial.runsDailyWork);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await updateDailyWork(runs);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Seçim kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <FormSection title="Günlük işler" description="Giriş-çıkış, mola, izin ve takas onayları kime gitsin?">
        <Card>
          <CardBody className="space-y-4">
            {error && <Alert tone="danger" title="Kaydedilemedi" onDismiss={() => setError(null)}>{error}</Alert>}
            {saved && <Alert tone="success" onDismiss={() => setSaved(false)}>Seçim kaydedildi.</Alert>}
            <fieldset className="min-w-0">
              <legend className="sr-only">Onaylar kime gitsin?</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {CHOICES.map((c) => (
                  <label key={c.title} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong p-3.5 transition-colors hover:border-line-hover has-checked:border-ink has-checked:bg-subtle/60">
                    <input type="radio" name="daily-work" checked={runs === c.runs} onChange={() => setRuns(c.runs)} className="mt-0.5 size-4 shrink-0 accent-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{c.title}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">{c.text}</span>
                    </span>
                    <c.icon aria-hidden="true" className="size-5 shrink-0 text-muted" />
                  </label>
                ))}
              </div>
            </fieldset>
            {initial.branches.length > 0 && (
              <ul className="space-y-1 text-[13px]">
                {initial.branches.map((b) => (
                  <li key={b.branchId} className="wrap-anywhere">
                    <span className="font-medium text-ink">{b.name}:</span>{" "}
                    <span className="text-muted">{b.managers.length > 0 ? b.managers.join(", ") : "yetkili yönetici yok, bildirimler sana geliyor"}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[13px] text-muted">Avans, abonelik ve belge bildirimleri her zaman sana gelir.</p>
          </CardBody>
          <CardFooter>
            <SaveButton loading={saving} />
          </CardFooter>
        </Card>
      </FormSection>
    </form>
  );
}
