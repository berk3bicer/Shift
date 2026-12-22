"use client";

import { useState } from "react";
import { Alert, Button, Card, CardBody, Field, SegmentedControl, Textarea } from "@/components/ui";
import { ApiClientError, sendFeedback } from "@/lib/api-client";

// Backend FeedbackKind (int) ile aynı sıra.
const KINDS = [
  { value: 0, label: "Sorun" },
  { value: 1, label: "Öneri" },
  { value: 2, label: "Soru" },
];

export function FeedbackForm({ email }: { email: string }) {
  const [kind, setKind] = useState(1);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setMsg({ ok: false, text: "Mesajını yaz." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await sendFeedback(kind, text);
      setText("");
      setMsg({ ok: true, text: "Mesajın bize ulaştı. Teşekkürler." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiClientError ? err.message : "Sunucuya ulaşılamadı. Tekrar dene." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardBody>
        <form onSubmit={onSubmit} className="space-y-4">
          {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
          <SegmentedControl label="Mesaj türü" value={kind} onChange={setKind} options={KINDS} />
          <Field label="Mesajın" htmlFor="message" hint={`Gerekirse ${email} adresinden ya da kayıtlı telefonundan sana ulaşırız.`}>
            <Textarea id="message" required maxLength={2000} rows={6} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy} className="max-sm:h-10 max-sm:w-full">
            Gönder
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
