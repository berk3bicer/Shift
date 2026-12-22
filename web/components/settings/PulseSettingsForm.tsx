"use client";

import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import { useRouter } from "next/navigation";
import { updatePulseSettings } from "@/lib/api-client";
import type { PulseSettingsDto } from "@/lib/types";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Checkbox } from "@/components/ui";

const OPTIONS: { key: keyof PulseSettingsDto; title: string; text: string }[] = [
  { key: "pulseEnabled", title: "Vardiya sonunda “nasıl geçti?” diye sor", text: "Çıkıştan sonra beş yüz ve isteğe bağlı yorum. Kimse cevap vermek zorunda değil." },
  { key: "thanksReminder", title: "Teşekkür etmeyi hatırlat", text: "O hafta kimseye teşekkür edilmediyse cuma öğleden sonra şube yöneticisine bir kez haber gider." },
];

export default function PulseSettingsForm({ initial, canEdit }: { initial: PulseSettingsDto; canEdit: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await updatePulseSettings(value);
      setResult({ ok: true, text: "Ayar kaydedildi." });
      router.refresh();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Ayar kaydedilemedi." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader icon={<HeartHandshake />} title="Nabız ve takdir" description="Vardiyaların nasıl geçtiğini duy, emeği gör." divider />
        <CardBody className="space-y-4">
          {result && <Alert tone={result.ok ? "success" : "danger"} onDismiss={() => setResult(null)}>{result.text}</Alert>}
          {OPTIONS.map((o) => (
            <label key={o.key} className="flex items-start gap-3">
              <Checkbox className="mt-0.5" disabled={!canEdit} checked={value[o.key]} onChange={(e) => setValue({ ...value, [o.key]: e.target.checked })} />
              <span>
                <span className="block text-sm font-medium text-ink">{o.title}</span>
                <span className="block text-[13px] text-muted">{o.text}</span>
              </span>
            </label>
          ))}
          {!canEdit && <p className="text-[13px] text-muted">Yalnız işletme sahibi değiştirir.</p>}
        </CardBody>
        {canEdit && (
          <CardFooter>
            <Button type="submit" loading={saving}>Kaydet</Button>
          </CardFooter>
        )}
      </Card>
    </form>
  );
}
