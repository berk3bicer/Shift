"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Inbox } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { markHandled } from "@/lib/admin";
import { FEEDBACK_KIND } from "@/lib/attention";
import { formatInstant } from "@/lib/date";
import { useAdmin } from "./AdminShell";
import { PhoneLinks } from "./PhoneLinks";

// İşletme sahiplerinin "Bize yaz"dan gönderdiği, henüz ilgilenilmemiş mesajlar.
export function MessageList() {
  const { tenants, messages, openTenant } = useAdmin();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handled(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await markHandled(id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem tamamlanamadı.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader title="Mesajlar" description="İşletme sahiplerinin panelden yazdıkları. İlgilendiklerin işletmenin geçmişinde kalır." />
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      {messages.length === 0 ? (
        <EmptyState bordered icon={<Inbox />} title="Yeni mesaj yok" description="İşletme sahipleri Bize yaz sayfasından yazınca burada görünür." />
      ) : (
        <ul className="grid items-start gap-4 xl:grid-cols-2">
          {messages.map((m) => {
            const phone = tenants.find((t) => t.id === m.tenantId)?.ownerPhone;
            return (
              <li key={m.id}>
                <Card className="p-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.from} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{m.tenantName}</p>
                      <p className="truncate text-xs text-muted">
                        {m.from}, {formatInstant(m.createdAt)}
                      </p>
                    </div>
                    <Badge tone={FEEDBACK_KIND[m.kind].tone}>{FEEDBACK_KIND[m.kind].label}</Badge>
                  </div>
                  <p className="mt-3.5 whitespace-pre-wrap break-words text-sm text-ink-soft">{m.text}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="button" size="sm" loading={busyId === m.id} onClick={() => handled(m.id)}>
                      İlgilendim
                    </Button>
                    <Button type="button" variant="secondary" size="sm" aria-label={`${m.tenantName}: aç`} onClick={() => openTenant(m.tenantId)}>
                      İşletmeyi aç
                    </Button>
                    {phone && (
                      <span className="ml-auto flex gap-1.5">
                        <PhoneLinks compact phone={phone} name={m.tenantName} />
                      </span>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
