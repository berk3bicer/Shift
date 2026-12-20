"use client";

import { useState } from "react";
import type { TimeClockDto } from "@/lib/types";
import { clockIn, clockOut, ApiClientError } from "@/lib/api-client";
import { LogIn, LogOut, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SegmentedControl,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui";
import { formatDayShort, formatTime, thisMondayIso, todayIso } from "@/lib/date";
import { formatDuration } from "@/lib/format";

type Period = "today" | "week" | "month" | "all";

// Puantaj (yönetici görünümü). Listede şubenin TÜM kayıtları. Giriş/Çıkış butonu
// GİRİŞ YAPAN KULLANICIYI (token, meId) damgalar — backend clock-in token-user'dır.
// QR (kendi telefonu) / PIN (paylaşılan tablet) yöntemi backend'e gönderilir.
// NOT (kapsam): "başka personeli PIN'le tablette damgalama" (gerçek Kiosk) backend
// clock-in-by-pin ucu gerektirir — yok; o yüzden buradaki giriş hep oturum sahibidir.
export default function TimeClockBoard({
  initialClocks,
  branchId,
  meId,
}: {
  initialClocks: TimeClockDto[];
  branchId: string;
  meId: string;
}) {
  const router = useRouter();
  const clocks = initialClocks;
  const [method, setMethod] = useState<number>(0); // 0=QR, 1=PIN
  const [loading, setLoading] = useState<"in" | "out" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("all");

  // Dönem süzgeci: giriş saatinin günü (duvar saati) üzerinden.
  const today = todayIso();
  const monday = thisMondayIso();
  const inPeriod = (c: TimeClockDto, p: Period) => {
    const day = c.checkInTime.slice(0, 10);
    if (p === "today") return day === today;
    if (p === "week") return day >= monday && day <= today;
    if (p === "month") return day.slice(0, 7) === today.slice(0, 7);
    return true;
  };
  const visible = clocks.filter((c) => inPeriod(c, period));
  const totalMinutes = visible.reduce((sum, c) => sum + (c.workedMinutes ?? 0), 0);
  const insideCount = visible.filter((c) => c.checkOutTime === null).length;
  const lateCount = visible.filter((c) => c.isLate).length;

  // Giriş yapan kullanıcının açık kaydı (token user = meId).
  const myOpenRecord = clocks.find((c) => c.userId === meId && c.checkOutTime === null);

  async function handleClockIn() {
    setError(null);
    setLoading("in");
    try {
      await clockIn(branchId, method);
      router.refresh(); // gerçek DB'den tazele (sahte optimistic değil)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Giriş yapılamadı.");
    } finally {
      setLoading(null);
    }
  }

  async function handleClockOut() {
    setError(null);
    setLoading("out");
    try {
      await clockOut();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Çıkış yapılamadı.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Puantaj"
        description="Ekibin giriş-çıkış kayıtları. Giriş ve Çıkış düğmeleri kendi mesaini kaydeder."
        actions={
          <>
            <SegmentedControl
              label="Giriş yöntemi"
              value={method}
              onChange={setMethod}
              options={[
                { value: 0, label: "QR (telefon)" },
                { value: 1, label: "PIN (tablet)" },
              ]}
            />
            <Button
              type="button"
              variant="success"
              leftIcon={<LogIn />}
              onClick={handleClockIn}
              loading={loading === "in"}
              disabled={!!myOpenRecord || loading !== null}
            >
              Giriş yap
            </Button>
            <Button
              type="button"
              variant="secondary"
              leftIcon={<LogOut />}
              onClick={handleClockOut}
              loading={loading === "out"}
              disabled={!myOpenRecord || loading !== null}
            >
              Çıkış yap
            </Button>
          </>
        }
      >
        {clocks.length > 0 && (
          <SegmentedControl<Period>
            label="Dönem"
            value={period}
            onChange={setPeriod}
            options={(
              [
                ["today", "Bugün"],
                ["week", "Bu hafta"],
                ["month", "Bu ay"],
                ["all", "Tümü"],
              ] as const
            ).map(([value, label]) => ({ value, label, count: clocks.filter((c) => inPeriod(c, value)).length }))}
          />
        )}
      </PageHeader>

      <div className="space-y-4">
        {error && (
          <Alert tone="danger" title="İşlem yapılamadı" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {clocks.length === 0 ? (
          <EmptyState
            bordered
            icon={<Clock />}
            title="Henüz kayıt yok"
            description="Giriş yapıldığında kayıtlar burada görünür."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            bordered
            icon={<Clock />}
            title="Bu dönemde kayıt yok"
            description="Daha eski kayıtlar için dönemi genişlet."
            action={
              <Button type="button" variant="secondary" onClick={() => setPeriod("all")}>
                Tümünü göster
              </Button>
            }
          />
        ) : (
          <Card className="overflow-hidden">
            <p className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-5 py-3 text-sm text-muted">
              <span>
                Toplam süre <strong className="font-semibold tabular-nums text-ink">{formatDuration(totalMinutes)}</strong>
              </span>
              <span>
                İçeride <strong className="font-semibold tabular-nums text-ink">{insideCount}</strong>
              </span>
              <span>
                Geç giriş <strong className="font-semibold tabular-nums text-ink">{lateCount}</strong>
              </span>
            </p>
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH>Tarih</TH>
                  <TH>Giriş</TH>
                  <TH>Çıkış</TH>
                  <TH>Yöntem</TH>
                  <TH align="right">Süre</TH>
                  <TH>Durum</TH>
                </TR>
              </THead>
              <TBody>
                {visible.map((clock) => (
                  <TR key={clock.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={clock.userFullName} size="sm" />
                        <span className="font-medium text-ink">{clock.userFullName}</span>
                      </div>
                    </TD>
                    <TD className="text-muted">{formatDayShort(clock.checkInTime)}</TD>
                    <TD className="tabular-nums">{formatTime(clock.checkInTime)}</TD>
                    <TD className="tabular-nums">{clock.checkOutTime ? formatTime(clock.checkOutTime) : "—"}</TD>
                    <TD className="text-xs text-muted">{clock.method || "—"}</TD>
                    <TD align="right" className="text-muted">
                      {clock.workedMinutes != null ? formatDuration(clock.workedMinutes) : "—"}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        {clock.checkOutTime ? (
                          <Badge tone="neutral">Tamamlandı</Badge>
                        ) : (
                          <Badge tone="warning" dot>
                            İçeride
                          </Badge>
                        )}
                        {clock.isLate && <Badge tone="danger">Geç kaldı</Badge>}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        )}
      </div>
    </>
  );
}
