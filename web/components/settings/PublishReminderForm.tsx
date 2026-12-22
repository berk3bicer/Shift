"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { useRouter } from "next/navigation";
import { updatePublishReminder, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Field, Select } from "@/components/ui";

export default function PublishReminderForm({ initialDays, canEdit }: { initialDays: number; canEdit: boolean }) {
  const router = useRouter();
  const [days, setDays] = useState(initialDays);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await updatePublishReminder(days);
      setResult({ ok: true, text: "Hatırlatma ayarı kaydedildi." });
      router.refresh();
    } catch (err) {
      setResult({ ok: false, text: err instanceof ApiClientError ? err.message : "Ayar kaydedilemedi." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader
          icon={<CalendarClock />}
          title="Plan yayını"
          description="Ekip planını ne kadar erken görürse o kadar rahat eder."
          divider
        />
        <CardBody className="space-y-4">
          {result && (
            <Alert tone={result.ok ? "success" : "danger"} onDismiss={() => setResult(null)}>
              {result.text}
            </Alert>
          )}
          <Field
            label="Yayınlanmayan haftayı hatırlat"
            htmlFor="publish-reminder"
            hint="Yalnızca sahibe ve şube yöneticilerine, hafta başına bir kez gider."
          >
            <Select
              id="publish-reminder"
              value={days}
              disabled={!canEdit}
              onChange={(e) => setDays(Number(e.target.value))}
              wrapperClassName="sm:max-w-xs"
            >
              <option value={0}>Kapalı</option>
              <option value={3}>3 gün önce (Cuma)</option>
              <option value={7}>1 hafta önce</option>
              <option value={14}>2 hafta önce</option>
            </Select>
          </Field>
        </CardBody>
        {canEdit && (
          <CardFooter>
            <Button type="submit" loading={saving}>
              Kaydet
            </Button>
          </CardFooter>
        )}
      </Card>
    </form>
  );
}
