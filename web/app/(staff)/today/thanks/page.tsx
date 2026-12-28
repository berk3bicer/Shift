import { HeartHandshake } from "lucide-react";
import { getMyThanks } from "@/lib/api-server";
import { formatDayLong } from "@/lib/date";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Teşekkürler | Shiftle" };

export default async function StaffThanksPage() {
  const thanks = await getMyThanks();
  return (
    <div className="panel:max-w-3xl">
      <PageHeader keepDescription title="Teşekkürler" description="Emeğin için sana yazılanlar. Yalnız sen ve yöneticilerin görür." />
      {thanks.length === 0 ? (
        <EmptyState bordered icon={<HeartHandshake />} title="Henüz teşekkür yok" description="Yöneticin sana teşekkür yazdığında burada görünür." />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {thanks.map((t) => (
              <li key={t.id} className="px-5 py-4">
                <p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{t.message}</p>
                <p className="mt-1.5 text-[13px] text-muted">{t.fromName}, {formatDayLong(t.workDate)} vardiyan için</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
