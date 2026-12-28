import type { ReactNode } from "react";
import { formatDayShort } from "@/lib/date";
import { formatMoney, formatNumber } from "@/lib/format";
import { signedItem, type SlipLine } from "@/lib/pay";
import { PAY_KIND } from "@/lib/status";
import type { MyPayItemDto } from "@/lib/types";
import { Button } from "@/components/ui/Button";

// Hesap pusulası: sayılar fiş gibi alt alta, en altta "Ödenecek". Yönetici ve personel aynı bileşeni
// görür; yalnız birkaç cümlenin kime seslendiği ve düğmeler değişir.
export default function PaySlip<T extends MyPayItemDto>({
  lines,
  gross,
  items,
  payable,
  paidLeaveDays = 0,
  viewer,
  money = true,
  note,
  onCancel,
  canCancel,
}: {
  lines: SlipLine[];
  gross: number | null;
  items: T[];
  payable: number | null;
  paidLeaveDays?: number;
  /** print: personele verilen kâğıt; yöneticiye seslenen öneri yazılmaz. */
  viewer: "manager" | "staff" | "print";
  /** false → kazanç personele gizli: yalnız saatler ve kendi kalemleri. */
  money?: boolean;
  note?: ReactNode;
  onCancel?: (item: T) => void;
  canCancel?: (item: T) => boolean;
}) {
  // Önce eklenen, sonra kesilen: yönetici de personel de aynı sırayı görür.
  const ordered = [...items].sort((a, b) => b.kind - a.kind || a.givenOn.localeCompare(b.givenOn));
  const amount = (value: number | null) => (value === null ? "—" : formatMoney(value));
  return (
    <div className="text-sm text-ink">
      <dl>
        {lines.map((l) => (
          <Row key={l.label} label={l.label} detail={money ? l.detail : null}>
            {money ? amount(l.amount) : l.detail}
          </Row>
        ))}
        {money && (
          <div className="mt-1.5 border-t border-dashed border-line-strong pt-1.5">
            <Row label={<span className="font-semibold">Brüt</span>}>
              <span className="font-semibold">{amount(gross)}</span>
            </Row>
          </div>
        )}
      </dl>
      {paidLeaveDays > 0 && (
        <p className="pb-1 text-[13px] text-muted">
          {viewer === "staff"
            ? `${formatNumber(paidLeaveDays)} gün yıllık izin kullandın. İzin ücreti bu hesaba dahil değil.`
            : `${formatNumber(paidLeaveDays)} gün yıllık izin kullandı. İzin ücreti brüte dahil değil${viewer === "manager" ? ", ek ödeme olarak ekleyebilirsin" : ""}.`}
        </p>
      )}

      {items.length > 0 && (
        <ul className="mt-1.5 border-t border-dashed border-line-strong pt-1.5">
          {ordered.map((i) => (
            <li key={i.id} className="flex items-start gap-3 py-1">
              <div className="min-w-0 flex-1">
                <p>
                  {PAY_KIND[i.kind]}
                  <span className="ml-2 text-[13px] text-muted">
                    {formatDayShort(i.givenOn)}
                    {i.partCount > 1 && `, ${i.partNo}/${i.partCount} taksit`}
                  </span>
                </p>
                {i.note && <p className="text-[13px] text-muted wrap-anywhere">{i.note}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular-nums">{signedItem(i.kind, i.amount)}</p>
                {onCancel && (canCancel?.(i) ?? true) && (
                  <Button type="button" variant="ghost" size="sm" className="-mr-3 print:hidden" onClick={() => onCancel(i)}>
                    İptal et<span className="sr-only">: {PAY_KIND[i.kind]}, {formatMoney(i.amount)}</span>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {money && (
        <p className="mt-2 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-3">
          <span className="text-heading">Ödenecek</span>
          <span className="whitespace-nowrap text-2xl font-semibold tracking-tight tabular-nums">{amount(payable)}</span>
        </p>
      )}
      {note && <p className="mt-2 text-[13px] text-muted">{note}</p>}
    </div>
  );
}

function Row({ label, detail, children }: { label: ReactNode; detail?: string | null; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="min-w-0">
        {label}
        {detail && <span className="block text-[13px] tabular-nums text-muted">{detail}</span>}
      </dt>
      <dd className="shrink-0 whitespace-nowrap text-right tabular-nums">{children}</dd>
    </div>
  );
}
