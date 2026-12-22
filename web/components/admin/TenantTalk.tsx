"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { Badge, Button, Field, Input, Skeleton, Textarea } from "@/components/ui";
import { addNote, setPhone } from "@/lib/admin";
import { FEEDBACK_KIND, SETUP_STEPS, setupCount } from "@/lib/attention";
import { formatDate, formatInstant, todayIso } from "@/lib/date";
import type { AdminHistoryDto, AdminTenantDto } from "@/lib/types";
import { PhoneLinks } from "./PhoneLinks";

type Run = (action: () => Promise<unknown>, done: string) => Promise<boolean>;

// İşletme penceresinin "Görüşme" sekmesi: kurulum nerede kaldı, telefon, notlar ve mesajlar.
export function TenantTalk({ tenant, history, busy, run }: { tenant: AdminTenantDto; history: AdminHistoryDto | null; busy: boolean; run: Run }) {
  const [phone, setPhoneText] = useState(tenant.ownerPhone ?? "");
  const [text, setText] = useState("");
  const [callBackOn, setCallBackOn] = useState("");

  async function savePhone(e: React.FormEvent) {
    e.preventDefault();
    await run(() => setPhone(tenant.id, phone), phone.trim() ? "Telefon kaydedildi." : "Telefon silindi.");
  }

  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => addNote(tenant.id, text, callBackOn || null), "Not kaydedildi.")) {
      setText("");
      setCallBackOn("");
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="kurulum">
        <h3 id="kurulum" className="text-heading text-ink">
          Kurulum: {setupCount(tenant)}/{SETUP_STEPS.length}
        </h3>
        <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {SETUP_STEPS.map((s) => {
            const done = tenant.setup[s.key];
            return (
              <li key={s.key} className={done ? "flex items-center gap-2 text-sm text-ink" : "flex items-center gap-2 text-sm text-muted"}>
                {done ? <Check aria-hidden="true" className="size-4 text-success" /> : <Minus aria-hidden="true" className="size-4 text-faint" />}
                {s.label}
                <span className="sr-only">{done ? ": tamam" : ": yapılmadı"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <form onSubmit={savePhone}>
        <Field label="Telefon" htmlFor="phone">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="phone"
              type="tel"
              maxLength={25}
              placeholder="0532 123 45 67"
              className="max-sm:h-10 sm:w-44!"
              value={phone}
              onChange={(e) => setPhoneText(e.target.value)}
            />
            {phone.trim() !== (tenant.ownerPhone ?? "") ? (
              <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                Kaydet
              </Button>
            ) : (
              tenant.ownerPhone && <PhoneLinks phone={tenant.ownerPhone} name={tenant.name} />
            )}
          </div>
        </Field>
      </form>

      <form onSubmit={saveNote} className="space-y-4 rounded-xl border border-line p-4">
        <Field label="Görüşme notu" htmlFor="talk">
          <Textarea
            id="talk"
            required
            maxLength={2000}
            placeholder="Ne konuştunuz, ne istedi?"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <Field label="Tekrar ara" htmlFor="callback" optional hint="Günü gelince işletme listenin başına çıkar. Boş bırakırsan eski hatırlatma kalkar.">
          <Input
            id="callback"
            type="date"
            min={todayIso()}
            className="max-sm:h-10 sm:w-44!"
            value={callBackOn}
            onChange={(e) => setCallBackOn(e.target.value)}
          />
        </Field>
        <Button type="submit" loading={busy} className="max-sm:h-10 max-sm:w-full">
          Notu kaydet
        </Button>
      </form>

      <section aria-labelledby="gorusmeler">
        <h3 id="gorusmeler" className="text-heading text-ink">
          Notlar ve mesajlar
        </h3>
        {tenant.callBackOn && <p className="mt-1 text-sm text-ink-soft">Tekrar arama günü: {formatDate(tenant.callBackOn)}</p>}
        <Entries history={history} />
      </section>
    </div>
  );
}

function Entries({ history }: { history: AdminHistoryDto | null }) {
  if (history === null) return <Skeleton className="mt-3 h-10" />;
  const entries = [
    ...history.notes.map((n) => ({ ...n, message: null })),
    ...history.messages.map((m) => ({ ...m, message: m })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (entries.length === 0) return <p className="mt-2 text-sm text-muted">Henüz not ya da mesaj yok.</p>;
  return (
    <ul className="mt-2 divide-y divide-line">
      {entries.map((e) => (
        <li key={e.id} className="py-2.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            {e.message ? (
              <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                <Badge tone={FEEDBACK_KIND[e.message.kind].tone}>{FEEDBACK_KIND[e.message.kind].label}</Badge>
                <span className="truncate">{e.message.from}</span>
              </span>
            ) : (
              <span className="font-medium text-ink">Notun</span>
            )}
            <span className="shrink-0 text-xs text-muted">{formatInstant(e.createdAt)}</span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-ink-soft">{e.text}</p>
        </li>
      ))}
    </ul>
  );
}
