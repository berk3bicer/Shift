"use client";

import { useState } from "react";
import { sayThanks } from "@/lib/api-client";
import { addDaysIso, todayIso } from "@/lib/date";
import { THANK_IDEAS } from "@/lib/pulse";
import type { PulseMemberDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";

export default function ThanksModal({
  branchId,
  team,
  to,
  onClose,
  onSent,
}: {
  branchId: string;
  team: PulseMemberDto[];
  to: { userId: string; workDate?: string } | null; // düğmeye basılan kişi ve günü
  onClose: () => void;
  onSent: (name: string) => void;
}) {
  const today = todayIso();
  const oldest = addDaysIso(today, -31);
  const dayFor = (id: string) => {
    const last = team.find((m) => m.userId === id)?.lastWorkDate;
    return last && last >= oldest && last <= today ? last : today;
  };
  const [userId, setUserId] = useState(to?.userId ?? "");
  const [day, setDay] = useState(to?.workDate && to.workDate >= oldest ? to.workDate : dayFor(to?.userId ?? ""));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await sayThanks({ branchId, userId, workDate: day, message: message.trim() });
      onSent(team.find((m) => m.userId === userId)?.name ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Teşekkür gönderilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Teşekkür et" onClose={onClose}>
      <form onSubmit={send}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Kime?" htmlFor="thanks-who">
            <Select
              id="thanks-who"
              required
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value);
                setDay(dayFor(e.target.value));
              }}
            >
              <option value="" disabled>Kişi seç</option>
              {team.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label="Hangi günün emeği?" htmlFor="thanks-day">
            <Input id="thanks-day" type="date" required min={oldest} max={today} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label="Mesajın" htmlFor="thanks-text" hint="Yalnız kendisine gider, ekibe duyurulmaz.">
            <Textarea
              id="thanks-text"
              required
              rows={3}
              maxLength={280}
              value={message}
              placeholder="Ne yaptığını yaz, daha çok anlam taşır"
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          <div className="flex flex-col items-start gap-1.5" role="group" aria-label="Hazır cümleler">
            {THANK_IDEAS.map((t) => (
              <Button key={t} type="button" size="sm" variant="secondary" className="h-auto! max-w-full whitespace-normal! py-1.5 text-left touch:min-h-10" onClick={() => setMessage(t)}>
                {t}
              </Button>
            ))}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={!userId || message.trim().length < 3}>Gönder</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
