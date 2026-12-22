"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Clock, LogIn, LogOut } from "lucide-react";
import { clockIn, clockOut } from "@/lib/api-client";
import { formatDayShort, formatTime } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui";
import type { TimeClockDto } from "@/lib/types";

// Personel Giriş/Çıkış. branchId /me'den (birincil şube; clock-in ZORUNLU alanı). Kimlik
// token'dan → kayıt sahtelenemez. Açık kayıt (checkOutTime=null) varsa "içeride".
export default function StaffClock({
  branchId,
  initialRecords,
  children,
}: {
  branchId: string | null;
  initialRecords: TimeClockDto[];
  children?: ReactNode; // vardiya sonu sorusu
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = initialRecords.find((r) => r.checkOutTime == null) ?? null;
  const history = initialRecords.filter((r) => r.checkOutTime != null).slice(0, 10);

  async function doClockIn() {
    if (!branchId) {
      setError("Şube bilgin bulunamadı — yöneticinle görüş.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await clockIn(branchId, 2); // Manual: QR zorunluysa backend reddeder, mesaj gösterilir
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  async function doClockOut() {
    setBusy(true);
    setError(null);
    try {
      await clockOut();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Çıkış yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger">{error}</Alert>}

      <Card>
        <div className="space-y-5 p-5">
          {/* Durum değişince (giriş/çıkış) blok yeniden yerine oturur: işlem gerçekleşti hissi. */}
          <div key={open ? "in" : "out"} className="flex animate-rise-in flex-col items-center gap-2 text-center">
            {open ? (
              <>
                <Badge tone="success" dot>
                  İçeridesin · {formatTime(open.checkInTime)}&apos;den beri
                </Badge>
                <p className="text-sm text-muted">Vardiyan bitince çıkış yapmayı unutma.</p>
              </>
            ) : (
              <>
                <Badge tone="neutral" dot>
                  Dışarıdasın
                </Badge>
                <p className="text-sm text-muted">Vardiyana başlarken giriş yap.</p>
              </>
            )}
          </div>
          {open ? (
            <Button
              type="button"
              size="lg"
              fullWidth
              loading={busy}
              onClick={doClockOut}
              leftIcon={<LogOut />}
            >
              Çıkış yap
            </Button>
          ) : (
            <Button
              type="button"
              variant="success"
              size="lg"
              fullWidth
              loading={busy}
              onClick={doClockIn}
              leftIcon={<LogIn />}
            >
              Giriş yap
            </Button>
          )}
        </div>
      </Card>

      {children}

      <section className="space-y-2">
        <h2 className="text-heading text-ink">Son kayıtlar</h2>
        {history.length === 0 ? (
          <EmptyState
            bordered
            compact
            icon={<Clock />}
            title="Henüz kayıt yok"
            description="Tamamlanan giriş/çıkışların burada görünür."
          />
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {history.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-ink">{formatDayShort(r.checkInTime)}</p>
                    <p className="text-[13px] tabular-nums text-muted">
                      {formatTime(r.checkInTime)} – {r.checkOutTime ? formatTime(r.checkOutTime) : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.isLate && <Badge tone="warning">Geç giriş</Badge>}
                    {r.workedMinutes != null && (
                      <span className="text-sm font-medium tabular-nums text-ink-soft">
                        {formatDuration(r.workedMinutes)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
