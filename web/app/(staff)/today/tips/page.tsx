import { HandCoins } from "lucide-react";
import { getMyTips } from "@/lib/api-server";
import { formatDayRange } from "@/lib/date";
import { formatHours, formatMoney, formatNumber } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Bahşişim | Shiftle" };

export default async function StaffTipsPage() {
  const tips = await getMyTips();
  return (
    <div>
      <PageHeader keepDescription title="Bahşişim" description="Havuz, çalışılan saate ve pozisyon puanına göre paylaşılır." />
      {tips.length === 0 ? (
        <EmptyState bordered icon={<HandCoins />} title="Henüz bahşiş payın yok" description="Bahşiş dağıtılınca payın burada görünür." />
      ) : (
        <ul className="space-y-3 panel:lg:grid panel:lg:grid-cols-2 panel:lg:gap-4 panel:lg:space-y-0">
          {tips.map((t) => (
            <li key={t.id}>
              <Card>
                <div className="flex items-start justify-between gap-3 px-5 pt-4">
                  <div>
                    <p className="text-[13px] text-muted">{formatDayRange(t.from, t.to)}, {t.branchName}</p>
                    <p className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{formatMoney(t.amount)}</p>
                  </div>
                  <Badge tone={t.paidAt ? "success" : "neutral"}>{t.paidAt ? "Ödendi" : "Ödenmedi"}</Badge>
                </div>
                <dl className="mt-3 grid grid-cols-3 divide-x divide-line border-t border-line text-center text-[13px]">
                  {[
                    ["Saatin", formatHours(t.hours)],
                    ["Puanın", formatNumber(t.points)],
                    ["Havuz", formatMoney(t.poolAmount)],
                  ].map(([label, value]) => (
                    <div key={label} className="px-2 py-2.5">
                      <dt className="text-muted">{label}</dt>
                      <dd className="font-medium tabular-nums text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
                  {t.amount > 0
                    ? `Senin saat × puanın ${formatNumber(t.hours * t.points)}, ekibin toplamı ${formatNumber(t.totalWeight)}. Havuzu ${t.peopleCount} kişi paylaştı.`
                    : "Bu dönemde saatin ya da puanın sıfır olduğu için pay çıkmadı."}
                  {t.isAdjusted && " Saatin ya da puanın elle düzeltildi; sorun varsa yöneticine sor."}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
