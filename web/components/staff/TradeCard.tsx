import { Badge, Button, type BadgeTone } from "@/components/ui";
import { addDaysIso, formatDayLong, formatDayRange } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { hoursText, tradeSides } from "@/lib/shift-swap";
import type { ShiftTradeDto, TradeShiftDto } from "@/lib/types";

const STATUS: Record<number, { label: string; tone: BadgeTone }> = {
  0: { label: "Karşı kişinin kabulü bekleniyor", tone: "warning" },
  1: { label: "Yönetici onayı bekleniyor", tone: "info" },
  2: { label: "Onaylandı", tone: "success" },
  3: { label: "Reddedildi", tone: "danger" },
  4: { label: "Vazgeçildi", tone: "neutral" },
};

// Bir takas talebi, bakan kişinin gözünden: ne verirsin, ne alırsın.
export default function TradeCard({
  t,
  myUserId,
  busy,
  onRespond,
  onWithdraw,
}: {
  t: ShiftTradeDto;
  myUserId: string;
  busy: boolean;
  onRespond: (accept: boolean) => void;
  onWithdraw: () => void;
}) {
  const st = STATUS[t.status] ?? { label: "Bilinmiyor", tone: "neutral" as BadgeTone };
  const isIncoming = t.targetUserId === myUserId;
  const { give, get } = tradeSides(t, myUserId);
  return (
    <li className={`space-y-2.5 px-5 py-3.5 ${busy || t.status >= 2 ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {isIncoming ? `${t.requesterName} sana teklif etti` : `Teklifin: ${t.targetName}`}
        </p>
        <Badge tone={st.tone}>{isIncoming && t.status === 0 ? "Cevabını bekliyor" : st.label}</Badge>
      </div>
      {t.scope === 1 && t.weekStart && (
        <p className="text-[13px] text-muted">{formatDayRange(t.weekStart, addDaysIso(t.weekStart, 6))} haftasının tüm vardiyaları</p>
      )}
      <dl className="space-y-2">
        <Side label="Verirsin" shifts={give} />
        <Side label="Alırsın" shifts={get} />
      </dl>
      {t.note && (
        <p className="whitespace-pre-line break-words text-[13px] text-ink-soft">
          <span className="text-muted">{t.requesterUserId === myUserId ? "Notun" : t.requesterName}: </span>
          {t.note}
        </p>
      )}
      {t.status === 0 && isIncoming && (
        <div className="flex gap-2">
          <Button type="button" variant="success" size="lg" loading={busy} disabled={busy} onClick={() => onRespond(true)}>
            Kabul et
          </Button>
          <Button type="button" variant="secondary" size="lg" disabled={busy} onClick={() => onRespond(false)}>
            Reddet
          </Button>
        </div>
      )}
      {t.status < 2 && t.requesterUserId === myUserId && (
        <Button type="button" variant="danger-soft" size="lg" disabled={busy} loading={busy} onClick={onWithdraw}>
          Geri çek
        </Button>
      )}
    </li>
  );
}

function Side({ label, shifts }: { label: string; shifts: TradeShiftDto[] }) {
  return (
    <div className="flex gap-3">
      <dt className="w-16 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 space-y-1 text-[13px] tabular-nums text-ink">
        {shifts.length === 0 && <p className="text-muted">Karşılık yok</p>}
        {shifts.map((s) => (
          <p key={s.id} className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: positionTone(s.positionColor) }} />
            <span className="min-w-0">
              <span className="font-medium">{formatDayLong(s.startTime)}</span> <span className="whitespace-nowrap">{hoursText(s)}</span>
            </span>
          </p>
        ))}
      </dd>
    </div>
  );
}
